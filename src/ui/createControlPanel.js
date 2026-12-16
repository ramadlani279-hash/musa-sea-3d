/**
 * Creates the minimal cinematic HUD:
 * - Opening dark fade-in + Title screen with MULAI CERITA button
 * - Dynamic short story captions synced to the timeline (no voiceover/dialogue)
 * - Only 3 story controls (MULAI CERITA, JEDA/LANJUTKAN, ULANGI) + simple audio volume toggle
 * - Final Moment quote, Qur'an reference, final title, and educational disclaimer
 *
 * @param {HTMLElement} parent
 * @param {{
 *   onStart: () => void,
 *   onTogglePause: () => void,
 *   onReset: () => void,
 *   onVolumeChange: (vol: number) => void,
 *   onToggleMute: () => void,
 *   onToggleExplore: () => void,
 *   onEnterAR: () => void,
 *   onPlaceAR: () => void,
 *   onStartAR: () => void,
 *   onExitAR: () => void
 * }} handlers
 */
export function createControlPanel(
  parent,
  {
    onStart, onTogglePause, onReset, onVolumeChange, onToggleMute, onToggleExplore,
    onEnterAR, onPlaceAR, onStartAR, onExitAR
  }
) {
  const root = document.createElement('div');
  root.className = 'cinema-ui';

  root.innerHTML = `
    <div class="cinema-fade-curtain" id="cinema-fade-curtain"></div>

    <div class="cinema-opening" id="cinema-opening">
      <div class="cinema-opening-inner">
        <p class="cinema-eyebrow">Visualisasi 3D Kisah Nabi Musa AS</p>
        <h1 class="cinema-main-title">
          <span class="cinema-title-top">MUSA</span>
          <span class="cinema-title-sub">THE PARTING OF THE SEA</span>
        </h1>
        <p class="cinema-opening-note">
          Ilustrasi edukatif berdasarkan kisah Al-Qur'an (QS. Asy-Syu'ara [26]: 60–68)
        </p>
        <div class="cinema-opening-actions">
          <button type="button" class="cinema-btn cinema-btn-start" id="btn-start-story">
            MULAI CERITA
          </button>
          <button type="button" class="cinema-btn cinema-btn-ar" id="btn-enter-ar" disabled>
            MODE AR
          </button>
        </div>
        <p class="cinema-ar-support-note" id="cinema-ar-support-note">
          AR tersedia di HP Android kompatibel melalui Chrome dan HTTPS.
        </p>
      </div>
    </div>

    <div class="cinema-ar-panel" id="cinema-ar-panel" aria-live="polite">
      <p class="cinema-ar-instruction" id="cinema-ar-instruction">
        Arahkan kamera ke lantai dan gerakkan HP perlahan untuk mendeteksi permukaan.
      </p>
      <div class="cinema-ar-actions">
        <button type="button" class="cinema-btn cinema-btn-ar" id="btn-place-ar" disabled>
          TEMPATKAN LAUT MERAH
        </button>
        <button type="button" class="cinema-btn cinema-btn-start" id="btn-start-ar" disabled>
          MULAI CERITA
        </button>
        <button type="button" class="cinema-btn cinema-btn-reset" id="btn-exit-ar">
          KELUAR AR
        </button>
      </div>
    </div>

    <div class="cinema-topbar" id="cinema-topbar">
      <div class="cinema-audio-box" aria-label="Kontrol Audio Lingkungan">
        <button type="button" class="cinema-audio-toggle" id="btn-audio-mute" aria-label="Bisukan atau Nyalakan Audio">
          🔊
        </button>
        <input
          type="range"
          id="input-audio-volume"
          class="cinema-volume-slider"
          min="0"
          max="1"
          step="0.05"
          value="0.65"
          aria-label="Volume Audio"
        />
      </div>

      <div class="cinema-playback-controls" id="cinema-playback-controls">
        <button type="button" class="cinema-btn cinema-btn-control" id="btn-pause-story">
          JEDA
        </button>
        <button type="button" class="cinema-btn cinema-btn-reset" id="btn-reset-story">
          ULANGI
        </button>
        <button type="button" class="cinema-btn cinema-btn-explore" id="btn-explore-3d" aria-pressed="false">
          JELAJAHI 3D
        </button>
      </div>
    </div>

    <div class="cinema-caption-wrap" aria-live="polite">
      <p class="cinema-caption" id="cinema-caption"></p>
    </div>

    <div class="cinema-ending" id="cinema-ending" aria-hidden="true">
      <div class="cinema-ending-card">
        <p class="cinema-ending-quote">
          "Allah menyelamatkan Nabi Musa AS dan Bani Israil, sedangkan Fir'aun beserta pasukannya ditenggelamkan."
        </p>
        <p class="cinema-ending-ref">QS. Asy-Syu'ara [26]: 60–68</p>
        <div class="cinema-ending-divider"></div>
        <h2 class="cinema-ending-title">MUSA — THE PARTING OF THE SEA</h2>
        <p class="cinema-ending-disclaimer">
          Visualisasi 3D ini merupakan ilustrasi edukatif berdasarkan kisah Al-Qur'an, bukan penggambaran bentuk kejadian yang sebenarnya.
        </p>
      </div>
    </div>
  `;

  parent.appendChild(root);

  const curtain = root.querySelector('#cinema-fade-curtain');
  const opening = root.querySelector('#cinema-opening');
  const playbackControls = root.querySelector('#cinema-playback-controls');
  const captionEl = root.querySelector('#cinema-caption');
  const ending = root.querySelector('#cinema-ending');

  const btnStart = root.querySelector('#btn-start-story');
  const btnPause = root.querySelector('#btn-pause-story');
  const btnReset = root.querySelector('#btn-reset-story');
  const btnExplore = root.querySelector('#btn-explore-3d');
  const btnEnterAR = root.querySelector('#btn-enter-ar');
  const btnPlaceAR = root.querySelector('#btn-place-ar');
  const btnStartAR = root.querySelector('#btn-start-ar');
  const btnExitAR = root.querySelector('#btn-exit-ar');
  const arPanel = root.querySelector('#cinema-ar-panel');
  const arInstruction = root.querySelector('#cinema-ar-instruction');
  const arSupportNote = root.querySelector('#cinema-ar-support-note');
  const btnMute = root.querySelector('#btn-audio-mute');
  const sliderVolume = root.querySelector('#input-audio-volume');

  // Reveal opening scene smoothly from dark screen
  const curtainTimer = window.setTimeout(() => {
    curtain.classList.add('is-revealed');
  }, 120);

  const handleVolumeInput = (e) => {
    onVolumeChange(Number(e.target.value));
  };

  btnStart.addEventListener('click', onStart);
  btnPause.addEventListener('click', onTogglePause);
  btnReset.addEventListener('click', onReset);
  btnExplore.addEventListener('click', onToggleExplore);
  btnEnterAR.addEventListener('click', onEnterAR);
  btnPlaceAR.addEventListener('click', onPlaceAR);
  btnStartAR.addEventListener('click', onStartAR);
  btnExitAR.addEventListener('click', onExitAR);
  btnMute.addEventListener('click', onToggleMute);
  sliderVolume.addEventListener('input', handleVolumeInput);

  let lastCaption = '';

  return {
    updateState({
      status, caption, showEnding, isMuted, isExploring = false,
      isAR = false, isARSupported = false, arHitDetected = false, arPlaced = false
    }) {
      const isOpening = status === 'opening';
      const isPaused = status === 'paused';
      const isEnded = status === 'ended';

      opening.classList.toggle('is-hidden', !isOpening || isAR);
      playbackControls.classList.toggle('is-visible', !isOpening);
      arPanel.classList.toggle('is-visible', isAR && isOpening);
      btnEnterAR.disabled = !isARSupported;
      btnEnterAR.textContent = isARSupported ? 'MODE AR' : 'AR TIDAK TERSEDIA';
      arSupportNote.textContent = isARSupported
        ? 'Markerless AR siap digunakan pada perangkat yang kompatibel.'
        : 'Mode AR memerlukan Chrome Android, dukungan ARCore, dan koneksi HTTPS.';
      btnPlaceAR.disabled = !arHitDetected || arPlaced;
      btnStartAR.disabled = !arPlaced;
      btnPlaceAR.textContent = arPlaced ? 'LAUT MERAH SUDAH DITEMPATKAN' : 'TEMPATKAN LAUT MERAH';
      arInstruction.textContent = arPlaced
        ? 'Berhasil! Tekan MULAI CERITA untuk menjalankan simulasi di area nyata.'
        : (arHitDetected
          ? 'Permukaan terdeteksi. Tekan TEMPATKAN LAUT MERAH.'
          : 'Arahkan kamera ke lantai dan gerakkan HP perlahan untuk mendeteksi permukaan.');

      btnPause.disabled = isOpening || isEnded;
      btnPause.textContent = isPaused ? 'LANJUTKAN' : 'JEDA';
      btnReset.disabled = isOpening;
      btnExplore.disabled = status === 'playing';
      btnExplore.textContent = isExploring ? 'KEMBALI SINEMATIK' : 'JELAJAHI 3D';
      btnExplore.setAttribute('aria-pressed', isExploring ? 'true' : 'false');

      if (caption !== lastCaption) {
        lastCaption = caption;
        if (caption) {
          captionEl.textContent = caption;
          captionEl.classList.add('is-visible');
        } else {
          captionEl.classList.remove('is-visible');
        }
      }

      ending.classList.toggle('is-visible', Boolean(showEnding));
      ending.setAttribute('aria-hidden', showEnding ? 'false' : 'true');

      btnMute.textContent = isMuted ? '🔇' : '🔊';
    },
    triggerCurtainReveal() {
      curtain.classList.remove('is-revealed');
      window.setTimeout(() => {
        curtain.classList.add('is-revealed');
      }, 60);
    },
    dispose() {
      window.clearTimeout(curtainTimer);
      btnStart.removeEventListener('click', onStart);
      btnPause.removeEventListener('click', onTogglePause);
      btnReset.removeEventListener('click', onReset);
      btnExplore.removeEventListener('click', onToggleExplore);
      btnEnterAR.removeEventListener('click', onEnterAR);
      btnPlaceAR.removeEventListener('click', onPlaceAR);
      btnStartAR.removeEventListener('click', onStartAR);
      btnExitAR.removeEventListener('click', onExitAR);
      btnMute.removeEventListener('click', onToggleMute);
      sliderVolume.removeEventListener('input', handleVolumeInput);
      if (root.parentNode === parent) {
        parent.removeChild(root);
      }
    },
  };
}
