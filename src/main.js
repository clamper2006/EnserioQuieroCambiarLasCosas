import * as THREE from 'three';
import { createStudioScene } from './core/scene.js';
import { createFormula1Car } from './vehicle/f1Car.js';
import {
  createVehicleState,
  resetVehicleState,
  createSkidPool,
  updatePhysics
} from './physics/vehiclePhysics.js';
import { createInputManager } from './input/inputManager.js';
import { createChaseCamera } from './camera/chaseCamera.js';

/**
 * Registers the PWA Service Worker and wires optional one-tap install button.
 */
function initPWA(installBtn) {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Non-fatal if SW registration fails in restricted preview contexts
    });
  }

  let deferredPrompt = null;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    if (installBtn) installBtn.classList.remove('hidden');
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    if (installBtn) installBtn.classList.add('hidden');
  });

  if (installBtn) {
    installBtn.addEventListener('click', async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      try {
        await deferredPrompt.userChoice;
      } finally {
        deferredPrompt = null;
        installBtn.classList.add('hidden');
      }
    });
  }
}

/**
 * Application bootstrap & deterministic simulation loop.
 */
function bootstrap() {
  const container = document.getElementById('canvas-container');
  const fallbackEl = document.getElementById('webgl-fallback');
  const speedDisplayEl = document.getElementById('speed-value');
  const installBtn = document.getElementById('install-btn');

  initPWA(installBtn);

  const studio = createStudioScene({ container, fallbackEl });
  if (!studio) return;

  const car = createFormula1Car(studio.scene);
  const carState = createVehicleState();
  const skidPool = createSkidPool(studio.scene, 90);
  const chaseCamera = createChaseCamera(studio.camera);

  function handleReset() {
    resetVehicleState(carState);
    skidPool.reset();
    chaseCamera.reset(carState);
  }

  const inputManager = createInputManager({
    controlsRoot: document.getElementById('touch-controls'),
    buttons: {
      forward: document.getElementById('btn-gas'),
      backward: document.getElementById('btn-brake'),
      left: document.getElementById('btn-left'),
      right: document.getElementById('btn-right'),
      drift: document.getElementById('btn-drift')
    },
    modeToggleBtn: document.getElementById('mode-toggle-btn'),
    modeLabelEl: document.getElementById('mode-toggle-label'),
    recalibrateBtn: document.getElementById('recalibrate-btn'),
    gyroToastEl: document.getElementById('gyro-toast'),
    portraitHintEl: document.getElementById('portrait-hint'),
    portraitDismissBtn: document.getElementById('portrait-dismiss-btn'),
    resetBtn: document.getElementById('reset-btn'),
    onReset: handleReset
  });

  const clock = new THREE.Clock();
  let rafId = null;
  let isPaused = false;
  let lastDisplayedKmh = -1;

  function animate() {
    rafId = requestAnimationFrame(animate);
    if (isPaused) return;

    const rawDelta = clock.getDelta();
    const clampedDelta = Math.min(rawDelta, 0.05);

    const inputState = inputManager.sample(clampedDelta, carState.speed);
    const step = updatePhysics(clampedDelta, inputState, carState, skidPool);

    car.syncVisuals(carState, step.delta, step.speedRatio, step.isBraking);
    studio.updateShadowFollow(carState.position);
    chaseCamera.update(carState, step.delta, step.speedRatio);

    if (step.kmh !== lastDisplayedKmh && speedDisplayEl) {
      lastDisplayedKmh = step.kmh;
      speedDisplayEl.textContent = step.kmh;
    }

    studio.render();
  }

  function onResize() {
    studio.resize();
  }

  function onVisibilityChange() {
    if (document.hidden) {
      isPaused = true;
      inputManager.clearAllInputs();
    } else {
      isPaused = false;
      clock.getDelta(); // Flush accumulated background delta
    }
  }

  function cleanup() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    window.removeEventListener('resize', onResize);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('beforeunload', cleanup);

    inputManager.dispose();
    skidPool.dispose();
    car.dispose();
    studio.dispose();
  }

  window.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('beforeunload', cleanup);

  chaseCamera.reset(carState);
  clock.start();
  animate();
}

window.addEventListener('DOMContentLoaded', bootstrap);
