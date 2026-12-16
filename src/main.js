import './style.css';
import { MusaSeaApp } from './app/MusaSeaApp.js';
import { createControlPanel } from './ui/createControlPanel.js';

const appContainer = document.querySelector('#app');
const musaSeaApp = new MusaSeaApp(appContainer);

const controlPanel = createControlPanel(appContainer, {
  onStart: () => musaSeaApp.startStory(),
  onTogglePause: () => musaSeaApp.togglePause(),
  onReset: () => {
    musaSeaApp.resetStory();
    controlPanel.triggerCurtainReveal();
  },
  onVolumeChange: (vol) => musaSeaApp.setVolume(vol),
  onToggleMute: () => musaSeaApp.toggleMute(),
  onToggleExplore: () => musaSeaApp.setExplorationMode(!musaSeaApp.isExploring),
  onEnterAR: async () => {
    try {
      await musaSeaApp.enterAR();
    } catch (error) {
      window.alert(error?.message || 'Mode AR gagal dimulai. Periksa izin kamera, HTTPS, dan dukungan ARCore.');
    }
  },
  onPlaceAR: () => musaSeaApp.placeARWorld(),
  onStartAR: () => musaSeaApp.startStory(),
  onExitAR: () => musaSeaApp.exitAR(),
});

const unsubscribe = musaSeaApp.onStateChange((state) => {
  controlPanel.updateState(state);
});

musaSeaApp.start();

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    unsubscribe();
    controlPanel.dispose();
    musaSeaApp.dispose();
  });
}
