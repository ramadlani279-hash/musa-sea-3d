import * as THREE from 'three';
import { smoothstep } from '../environment/createTerrain.js';

/**
 * Directs cinematic camera framing across the Opening and all 7 story scenes.
 * Uses pre-allocated vectors with zero per-frame object allocations.
 * @param {THREE.PerspectiveCamera} camera
 * @returns {{ update: (mode: 'opening' | 'story', storyTime: number, idleTime: number) => void }}
 */
export function createCinematicCamera(camera) {
  const pos = new THREE.Vector3();
  const target = new THREE.Vector3();
  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const tA = new THREE.Vector3();
  const tB = new THREE.Vector3();

  function setInterpolated(ax, ay, az, bx, by, bz, tax, tay, taz, tbx, tby, tbz, alpha) {
    pA.set(ax, ay, az);
    pB.set(bx, by, bz);
    tA.set(tax, tay, taz);
    tB.set(tbx, tby, tbz);
    pos.lerpVectors(pA, pB, alpha);
    target.lerpVectors(tA, tB, alpha);
  }

  return {
    update(mode, storyTime, idleTime) {
      let fov = 48;

      if (mode === 'opening') {
        // Gentle approach over the sunlit ocean toward the shore
        const drift = (Math.sin(idleTime * 0.16) + 1) * 0.5;
        setInterpolated(
          26, 25, 76,
          16, 20, 58,
          0, 10.5, 22,
          0, 10.2, 36,
          drift
        );
        fov = 48;
      } else if (storyTime < 10.5) {
        // Scene 01: High wide establishing shot showing Bani Israil trapped before sea & Pharaoh pursuing
        const t = smoothstep(0.0, 10.5, storyTime);
        setInterpolated(
          26, 28, 88,
          20, 21, 71,
          0, 10.5, 62,
          0, 10.2, 52,
          t
        );
        fov = THREE.MathUtils.lerp(50, 46, t);
      } else if (storyTime < 19.0) {
        // Scene 02: Smooth glide to Character Rear Shot behind Musa (strictly from behind, zero face)
        const approach = smoothstep(10.5, 13.0, storyTime);
        const holdDrift = smoothstep(13.0, 19.0, storyTime);

        if (storyTime < 13.0) {
          setInterpolated(
            20, 21, 71,
            1.45, 12.15, 49.4,
            0, 10.2, 52,
            0, 11.4, 24,
            approach
          );
          fov = THREE.MathUtils.lerp(46, 42, approach);
        } else {
          setInterpolated(
            1.45, 12.15, 49.4,
            1.05, 11.95, 48.2,
            0, 11.4, 24,
            0, 10.4, 10,
            holdDrift
          );
          fov = THREE.MathUtils.lerp(42, 44, holdDrift);
        }
      } else if (storyTime < 23.8) {
        // Scene 03A: Wide shot capturing the sea ripping open into two giant walls
        const t = smoothstep(19.0, 23.8, storyTime);
        setInterpolated(
          1.05, 11.95, 48.2,
          13.0, 20.5, 45.0,
          0, 10.4, 10,
          0, 7.0, 4,
          t
        );
        fov = THREE.MathUtils.lerp(44, 52, t);
      } else if (storyTime < 27.2) {
        // Scene 03B: Dramatic Low-Angle Shot inside corridor looking up at towering 14.8-unit walls
        const t = smoothstep(23.8, 27.2, storyTime);
        setInterpolated(
          1.8, 2.6, 22.0,
          -1.4, 3.0, 10.0,
          -4.5, 11.5, -14.0,
          3.8, 11.8, -18.0,
          t
        );
        fov = 56;
      } else if (storyTime < 30.5) {
        // Scene 03C: Canyon tracking shot highlighting length, splashes, and fish behind walls
        const t = smoothstep(27.2, 30.5, storyTime);
        setInterpolated(
          -1.4, 3.0, 10.0,
          2.2, 5.4, 32.0,
          3.8, 11.8, -18.0,
          0.0, 4.8, -22.0,
          t
        );
        fov = THREE.MathUtils.lerp(56, 48, t);
      } else if (storyTime < 39.2) {
        // Scene 04A: Tracking shot following Bani Israil crossing the long dry seabed path
        const t = smoothstep(30.5, 39.2, storyTime);
        const leadZ = THREE.MathUtils.lerp(42.0, -34.0, t);
        pos.set(
          THREE.MathUtils.lerp(3.2, -2.6, t),
          THREE.MathUtils.lerp(7.5, 4.2, smoothstep(30.5, 33.5, storyTime)),
          leadZ + 12.5
        );
        target.set(0, THREE.MathUtils.lerp(5.5, 3.4, t), leadZ - 18.0);
        fov = 50;
      } else if (storyTime < 44.5) {
        // Scene 04B: Wide Far-Shore arrival shot showing the entire crowd reaching dry land
        const t = smoothstep(39.2, 44.5, storyTime);
        setInterpolated(
          -2.6, 4.2, -21.5,
          17.5, 17.5, -44.0,
          0, 3.4, -52.0,
          0, 9.8, -60.0,
          t
        );
        fov = THREE.MathUtils.lerp(50, 48, t);
      } else if (storyTime < 52.5) {
        // Scene 05: Tense canyon reverse-shot showing Pharaoh's chariots & army charging between water walls
        const t = smoothstep(44.5, 52.5, storyTime);
        setInterpolated(
          -2.8, 3.8, 8.0,
          2.8, 4.2, -24.0,
          0, 4.2, 32.0,
          0, 2.2, 6.0,
          t
        );
        fov = 52;
      } else if (storyTime < 60.5) {
        // Scene 06: Wide ocean shot showing the giant water walls crashing shut over the corridor
        const t = smoothstep(52.5, 60.5, storyTime);
        setInterpolated(
          18.0, 19.5, 24.0,
          24.0, 24.5, 14.0,
          0, 6.5, -4.0,
          0, 8.5, -10.0,
          t
        );
        fov = 52;
      } else {
        // Scene 07: Serene ascending aerial-style pullback across the calming sunlit sea
        const t = smoothstep(60.5, 70.0, storyTime);
        setInterpolated(
          24.0, 24.5, 14.0,
          34.0, 35.0, 52.0,
          0, 8.5, -10.0,
          -4.0, 9.5, -24.0,
          t
        );
        fov = THREE.MathUtils.lerp(52, 46, t);
      }

      // Subtle atmospheric handheld breathing motion
      const swayTime = mode === 'opening' ? idleTime : storyTime;
      pos.x += Math.sin(swayTime * 0.55) * 0.08;
      pos.y += Math.cos(swayTime * 0.42) * 0.06;

      camera.position.copy(pos);
      camera.lookAt(target);
      if (Math.abs(camera.fov - fov) > 0.05) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
    },
  };
}
