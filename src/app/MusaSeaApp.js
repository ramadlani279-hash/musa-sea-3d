import * as THREE from 'three';
import { SCENE_CONFIG } from '../config/sceneConfig.js';
import { createScene } from '../scene/createScene.js';
import { createCamera } from '../scene/createCamera.js';
import { createRenderer } from '../scene/createRenderer.js';
import { createControls } from '../scene/createControls.js';
import { createLights } from '../scene/createLights.js';
import { createSkyDome } from '../environment/createSkyDome.js';
import { createTerrain, smoothstep } from '../environment/createTerrain.js';
import { createSea } from '../environment/createSea.js';
import { createSandPath } from '../environment/createSandPath.js';
import { createWaterSplashes } from '../environment/createWaterSplashes.js';
import { createWaterParticles } from '../environment/createWaterParticles.js';
import { createFishSchool } from '../environment/createFishSchool.js';
import { createMusaFigure } from '../characters/createMusaFigure.js';
import { createIsraelitesCrowd } from '../characters/createIsraelitesCrowd.js';
import { createPharaohArmy } from '../characters/createPharaohArmy.js';
import { createCinematicCamera } from '../camera/createCinematicCamera.js';
import { createAudioEngine } from '../audio/createAudioEngine.js';

const MAX_DELTA_SECONDS = 0.05;

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Coordinates the 3D story experience: unified 7-scene timeline, cinematic camera,
 * characters, environment, sea parting simulation, audio, and lifecycle cleanup.
 */
export class MusaSeaApp {
  /**
   * @param {HTMLElement} container
   */
  constructor(container) {
    if (!container) {
      throw new Error('MusaSeaApp requires a valid container element.');
    }

    this.container = container;
    this.animationFrameId = null;
    this.isStarted = false;
    this.lastTimestamp = null;
    this.isAR = false;
    this.isARSupported = false;
    this.arHitDetected = false;
    this.arPlaced = false;
    this.arSession = null;
    this.arHitTestSource = null;
    this.arReferenceSpace = null;
    this.arViewerSpace = null;
    this.arReticle = null;
    this.arScale = 0.075;

    this.status = 'opening'; // 'opening' | 'playing' | 'paused' | 'ended'
    this.storyTime = 0;
    this.idleTime = 0;
    this.totalDuration = SCENE_CONFIG.story.totalDuration;
    this.isMuted = false;
    this.stateListeners = new Set();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.scene = createScene();
    this.camera = createCamera(width, height);
    this.renderer = createRenderer(container);
    this.renderer.xr.enabled = true;
    this.renderer.xr.setReferenceSpaceType('local-floor');
    this.controls = createControls(this.camera, this.renderer.domElement);
    this.controls.enabled = false;
    this.isExploring = false;
    this.cameraDirector = createCinematicCamera(this.camera);

    this.lights = createLights();
    this.skyDome = createSkyDome();
    this.terrain = createTerrain();
    this.sandPath = createSandPath();
    this.sea = createSea();
    this.waterSplashes = createWaterSplashes();
    this.waterParticles = createWaterParticles();
    this.fishSchool = createFishSchool();

    this.musaFigure = createMusaFigure();
    this.israelitesCrowd = createIsraelitesCrowd();
    this.pharaohArmy = createPharaohArmy();

    this.audio = createAudioEngine();

    // Keep the complete story in one root so it can be placed as a single
    // markerless AR experience without rebuilding any of its animated objects.
    this.worldGroup = new THREE.Group();
    this.worldGroup.name = 'MusaSeaWorld';
    this.worldGroup.add(
      this.lights.group,
      this.skyDome.group,
      this.terrain.group,
      this.sandPath.mesh,
      this.fishSchool.mesh,
      this.musaFigure.group,
      this.israelitesCrowd.mesh,
      this.pharaohArmy.group,
      this.sea.group,
      this.waterSplashes.group,
      this.waterParticles.points
    );
    this.scene.add(this.worldGroup);

    this.arReticle = this.createARReticle();
    this.scene.add(this.arReticle);
    this.arReticle.visible = false;

    this.applySceneStateAtTime(0, 0);
    this.checkARSupport();

    this.handleResize = this.handleResize.bind(this);
    this.animate = this.animate.bind(this);
    window.addEventListener('resize', this.handleResize);
  }

  /**
   * Subscribes UI to timeline and playback state snapshots.
   * @param {(state: { status: string, caption: string, showEnding: boolean, isMuted: boolean }) => void} listener
   * @returns {() => void}
   */
  onStateChange(listener) {
    this.stateListeners.add(listener);
    listener(this.getStateSnapshot());
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  getActiveCaption() {
    if (this.status === 'opening') return '';
    const scenes = SCENE_CONFIG.story.scenes;
    for (let i = 0; i < scenes.length; i++) {
      const s = scenes[i];
      if (this.storyTime >= s.textStart && this.storyTime <= s.textEnd) {
        return s.caption;
      }
    }
    return '';
  }

  getStateSnapshot() {
    return {
      status: this.status,
      caption: this.getActiveCaption(),
      showEnding: this.status !== 'opening' && this.storyTime >= 61.8,
      isMuted: this.isMuted,
      isExploring: this.isExploring,
      isAR: this.isAR,
      isARSupported: this.isARSupported,
      arHitDetected: this.arHitDetected,
      arPlaced: this.arPlaced,
    };
  }

  emitState() {
    const snapshot = this.getStateSnapshot();
    this.stateListeners.forEach((listener) => listener(snapshot));
  }

  /**
   * Computes sea parting progress, storm intensity, and sunlight break at a given story time.
   * @param {number} t
   */
  evaluateEnvironmentParams(t) {
    let partProgress = 0;
    if (t >= 19.0 && t < 26.5) {
      partProgress = easeInOutCubic((t - 19.0) / SCENE_CONFIG.parting.durationSeconds);
    } else if (t >= 26.5 && t < 53.0) {
      partProgress = 1.0;
    } else if (t >= 53.0 && t < 57.8) {
      partProgress =
        1.0 - easeInOutCubic((t - 53.0) / SCENE_CONFIG.parting.closeDurationSeconds);
    }

    const stormBuild = smoothstep(48.0, 54.5, t) * (1.0 - smoothstep(58.5, 64.0, t));
    const staffSun = smoothstep(11.5, 15.0, t) * (1.0 - smoothstep(17.5, 20.5, t));
    const finalSun = smoothstep(60.5, 67.0, t);

    const sunBreak =
      this.status === 'opening'
        ? 0.48
        : 0.28 + staffSun * 0.35 + finalSun * 0.68 - stormBuild * 0.2;

    return { partProgress, storm: stormBuild, sunBreak };
  }

  /**
   * Synchronizes all 3D entities, shaders, camera, and audio to the current timeline position.
   * @param {number} storyTime
   * @param {number} deltaTime
   */
  applySceneStateAtTime(storyTime, deltaTime) {
    const { partProgress, storm, sunBreak } = this.evaluateEnvironmentParams(storyTime);

    this.sea.setPartProgress(partProgress);
    this.sea.setStormIntensity(storm);
    this.waterSplashes.setPartProgress(partProgress);
    this.waterSplashes.setStormBoost(storm);
    this.waterParticles.setPartProgress(partProgress);

    this.lights.setMood({
      sunBoost: 0.85 + sunBreak * 0.45 - storm * 0.2,
      rimBoost: 0.9 + partProgress * 0.35 + storm * 0.25,
    });

    if (deltaTime > 0) {
      this.sea.update(deltaTime);
      this.waterSplashes.update(deltaTime);
      this.waterParticles.update(deltaTime);
      this.fishSchool.update(deltaTime);
      this.skyDome.update(deltaTime, { sunBreak, storm });
    } else {
      this.skyDome.update(0, { sunBreak, storm });
    }

    const charDelta = this.status === 'opening' ? 0 : deltaTime;
    this.musaFigure.updateAtTime(storyTime, charDelta);
    this.israelitesCrowd.updateAtTime(storyTime, charDelta);
    this.pharaohArmy.updateAtTime(storyTime, charDelta);

    if (!this.isExploring) {
      const camMode = this.status === 'opening' ? 'opening' : 'story';
      this.cameraDirector.update(camMode, storyTime, this.idleTime);
    }

    this.audio.update(storyTime, {
      partProgress,
      storm,
      crossing: storyTime >= 29.2 && storyTime < 43.8,
      chasing: (storyTime >= 0.5 && storyTime < 9.5) || (storyTime >= 44.6 && storyTime < 53.5),
    });
  }

  startStory() {
    if (this.status !== 'opening') return;
    if (this.isAR && !this.arPlaced) return;
    this.setExplorationMode(false);
    this.audio.unlock();
    this.audio.setPaused(false);
    this.storyTime = 0;
    this.status = 'playing';
    this.emitState();
  }

  togglePause() {
    if (this.status === 'playing') {
      this.status = 'paused';
      this.audio.setPaused(true);
      this.emitState();
    } else if (this.status === 'paused') {
      this.status = 'playing';
      this.audio.setPaused(false);
      this.emitState();
    }
  }

  resetStory() {
    this.setExplorationMode(false);
    this.storyTime = 0;
    this.idleTime = 0;
    this.status = 'opening';
    this.audio.setPaused(true);
    this.applySceneStateAtTime(0, 0);
    this.emitState();
  }

  /**
   * Enables free 3D inspection while the story is not actively playing.
   * The cinematic director resumes when exploration is turned off.
   * @param {boolean} enabled
   */
  setExplorationMode(enabled) {
    if (enabled && this.status === 'playing') return;
    this.isExploring = Boolean(enabled);

    if (this.isExploring) {
      const direction = this.camera.getWorldDirection(new (this.camera.position.constructor)());
      this.controls.target.copy(this.camera.position).addScaledVector(direction, 25);
      this.controls.enabled = true;
      this.controls.update();
    } else {
      this.controls.enabled = false;
      const camMode = this.status === 'opening' ? 'opening' : 'story';
      this.cameraDirector.update(camMode, this.storyTime, this.idleTime);
    }

    this.emitState();
  }

  createARReticle() {
    const geometry = new THREE.RingGeometry(0.12, 0.17, 40);
    geometry.rotateX(-Math.PI / 2);
    const material = new THREE.MeshBasicMaterial({
      color: 0xffd778,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const reticle = new THREE.Mesh(geometry, material);
    reticle.name = 'ARSurfaceReticle';
    reticle.matrixAutoUpdate = false;
    return reticle;
  }

  async checkARSupport() {
    try {
      this.isARSupported = Boolean(
        navigator.xr && await navigator.xr.isSessionSupported('immersive-ar')
      );
    } catch {
      this.isARSupported = false;
    }
    this.emitState();
  }

  async enterAR() {
    if (!this.isARSupported || !navigator.xr) {
      throw new Error('Mode AR tidak tersedia. Gunakan Chrome Android pada HP yang mendukung ARCore dan buka aplikasi melalui HTTPS.');
    }
    if (this.arSession) return;

    try {
      const overlayRoot = this.container.querySelector('.cinema-ui') || this.container;
      const session = await navigator.xr.requestSession('immersive-ar', {
        requiredFeatures: ['hit-test', 'local-floor'],
        optionalFeatures: ['dom-overlay'],
        domOverlay: { root: overlayRoot },
      });

      this.arSession = session;
      this.isAR = true;
      this.arHitDetected = false;
      this.arPlaced = false;
      this.worldGroup.visible = false;

      this.scene.background = null;
      this.scene.fog = null;
      this.skyDome.group.visible = false;
      // The full desert terrain spans hundreds of virtual metres. Hide it in AR
      // so the sea-crossing diorama stays within a practical room-sized footprint.
      this.terrain.group.visible = false;
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.xr.enabled = true;
      this.renderer.xr.setReferenceSpaceType('local-floor');

      await this.renderer.xr.setSession(session);
      this.arReferenceSpace = await session.requestReferenceSpace('local-floor');
      this.arViewerSpace = await session.requestReferenceSpace('viewer');
      this.arHitTestSource = await session.requestHitTestSource({ space: this.arViewerSpace });

      session.addEventListener('end', this.handleAREnd, { once: true });
      this.emitState();
    } catch (error) {
      const failedSession = this.arSession;
      this.restoreFromAR();
      if (failedSession) {
        try { await failedSession.end(); } catch { /* session may already be closed */ }
      }
      throw error;
    }
  }

  updateARHitTest(xrFrame) {
    if (!this.isAR || !xrFrame || !this.arHitTestSource || !this.arReferenceSpace) return;

    const hitResults = xrFrame.getHitTestResults(this.arHitTestSource);
    const hit = hitResults[0];

    if (hit) {
      const pose = hit.getPose(this.arReferenceSpace);
      if (pose) {
        this.arReticle.visible = !this.arPlaced;
        if (!this.arPlaced) this.arReticle.matrix.fromArray(pose.transform.matrix);
        if (!this.arHitDetected) {
          this.arHitDetected = true;
          this.emitState();
        }
        this.latestARHitMatrix = pose.transform.matrix;
        return;
      }
    }

    if (!this.arPlaced) this.arReticle.visible = false;
    if (this.arHitDetected) {
      this.arHitDetected = false;
      this.emitState();
    }
    this.latestARHitMatrix = null;
  }

  placeARWorld() {
    if (!this.isAR || !this.latestARHitMatrix || this.arPlaced) return false;

    const matrix = new THREE.Matrix4().fromArray(this.latestARHitMatrix);
    const position = new THREE.Vector3();
    const quaternion = new THREE.Quaternion();
    const hitScale = new THREE.Vector3();
    matrix.decompose(position, quaternion, hitScale);

    this.worldGroup.position.copy(position);
    // Raise the model origin so the central sandy path rests on the detected floor.
    const floorOffset = new THREE.Vector3(0, -0.28 * this.arScale, 0).applyQuaternion(quaternion);
    this.worldGroup.position.add(floorOffset);
    this.worldGroup.quaternion.copy(quaternion);
    this.worldGroup.scale.setScalar(this.arScale);
    this.worldGroup.visible = true;

    this.arPlaced = true;
    this.arReticle.visible = false;
    this.emitState();
    return true;
  }

  async exitAR() {
    if (this.arSession) {
      try {
        await this.arSession.end();
      } catch {
        this.restoreFromAR();
      }
    } else {
      this.restoreFromAR();
    }
  }

  handleAREnd = () => {
    this.restoreFromAR();
  };

  restoreFromAR() {
    if (this.status === 'playing') {
      this.status = 'paused';
      this.audio.setPaused(true);
    }

    if (this.arHitTestSource) {
      try { this.arHitTestSource.cancel(); } catch { /* already ended */ }
    }
    this.arHitTestSource = null;
    this.arReferenceSpace = null;
    this.arViewerSpace = null;
    this.latestARHitMatrix = null;
    this.arSession = null;
    this.isAR = false;
    this.arHitDetected = false;
    this.arPlaced = false;

    if (this.arReticle) this.arReticle.visible = false;
    if (this.worldGroup) {
      this.worldGroup.visible = true;
      this.worldGroup.position.set(0, 0, 0);
      this.worldGroup.quaternion.identity();
      this.worldGroup.scale.setScalar(1);
    }
    if (this.scene) {
      this.scene.background = new THREE.Color(SCENE_CONFIG.sky.color);
      this.scene.fog = new THREE.FogExp2(SCENE_CONFIG.sky.color, SCENE_CONFIG.sky.fogDensity);
    }
    if (this.skyDome) this.skyDome.group.visible = true;
    if (this.terrain) this.terrain.group.visible = true;
    if (this.renderer) this.renderer.setClearColor(0x000000, 1);

    this.emitState();
  }

  setVolume(vol) {
    this.audio.setVolume(vol);
  }

  toggleMute() {
    this.isMuted = !this.isMuted;
    this.audio.setMuted(this.isMuted);
    this.emitState();
  }

  start() {
    if (this.isStarted) return;
    this.isStarted = true;
    this.lastTimestamp = null;
    this.renderer.setAnimationLoop(this.animate);
  }

  handleResize() {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    this.camera.aspect = width / Math.max(height, 1);
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
  }

  animate(timestamp, xrFrame) {
    if (this.isAR) this.updateARHitTest(xrFrame);

    if (this.lastTimestamp === null) {
      this.lastTimestamp = timestamp;
    }

    const rawDelta = (timestamp - this.lastTimestamp) * 0.001;
    this.lastTimestamp = timestamp;
    const deltaTime = Math.min(Math.max(rawDelta, 0), MAX_DELTA_SECONDS);

    if (this.status === 'opening') {
      this.idleTime += deltaTime;
      this.applySceneStateAtTime(0, deltaTime);
    } else if (this.status === 'playing') {
      const prevCaption = this.getActiveCaption();
      const prevEnding = this.storyTime >= 61.8;

      this.storyTime = Math.min(this.storyTime + deltaTime, this.totalDuration);
      this.applySceneStateAtTime(this.storyTime, deltaTime);

      if (this.storyTime >= this.totalDuration) {
        this.status = 'ended';
        this.emitState();
      } else if (
        this.getActiveCaption() !== prevCaption ||
        (this.storyTime >= 61.8) !== prevEnding
      ) {
        this.emitState();
      }
    } else if (this.status === 'ended') {
      // Hold final serene sunlit aerial ocean view while water gently shimmers.
      // In exploration mode, keep the user's manually selected camera view.
      this.applySceneStateAtTime(this.totalDuration, deltaTime);
    }
    // When paused, the story timeline remains frozen. OrbitControls may still move the camera.

    if (this.isExploring) this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    this.isStarted = false;
    if (this.arSession) {
      try { this.arSession.end(); } catch { /* session already ended */ }
      this.arSession = null;
    }

    window.removeEventListener('resize', this.handleResize);
    this.stateListeners.clear();

    this.controls.dispose();
    if (this.arReticle) {
      this.arReticle.geometry.dispose();
      this.arReticle.material.dispose();
    }
    this.audio.dispose();
    this.skyDome.dispose();
    this.terrain.dispose();
    this.sandPath.geometry.dispose();
    this.sandPath.material.dispose();
    this.sea.dispose();
    this.waterSplashes.dispose();
    this.waterParticles.dispose();
    this.fishSchool.dispose();
    this.musaFigure.dispose();
    this.israelitesCrowd.dispose();
    this.pharaohArmy.dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
