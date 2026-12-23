import * as THREE from 'three';

const GYRO_CONFIG = {
  deadzoneDeg: 3.0,
  maxTiltDeg: 28.0,
  smoothingRate: 12.0,
  sensorProbeMs: 1200
};

const IDLE_FADE_MS = 3500;

/**
 * Normalizes an angular delta in degrees to [-180, 180].
 */
function normalizeAngleDeg(delta) {
  let d = delta % 360;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

/**
 * Extracts steering tilt angle in degrees based on current screen orientation,
 * returning positive values when steering left and negative when steering right.
 */
function readOrientedTiltDeg(event) {
  const beta = typeof event.beta === 'number' ? event.beta : null;
  const gamma = typeof event.gamma === 'number' ? event.gamma : null;
  if (beta === null && gamma === null) return null;

  const angle =
    (window.screen && window.screen.orientation && typeof window.screen.orientation.angle === 'number'
      ? window.screen.orientation.angle
      : typeof window.orientation === 'number'
        ? window.orientation
        : 0) % 360;

  const normalizedAngle = angle < 0 ? angle + 360 : angle;

  if (normalizedAngle === 90 && beta !== null) {
    return -beta;
  }
  if (normalizedAngle === 270 && beta !== null) {
    return beta;
  }
  if (normalizedAngle === 180 && gamma !== null) {
    return gamma;
  }
  return gamma !== null ? -gamma : 0;
}

/**
 * Unified input channel [-1, 1] combining Keyboard, Multi-Touch Pointer Events,
 * and opt-in calibrated Gyroscope steering, plus contextual idle fade & portrait hint.
 */
export function createInputManager({
  controlsRoot,
  buttons,
  modeToggleBtn,
  modeLabelEl,
  recalibrateBtn,
  gyroToastEl,
  portraitHintEl,
  portraitDismissBtn,
  resetBtn,
  onReset
}) {
  const isTouchCapable =
    typeof window !== 'undefined' &&
    (('ontouchstart' in window) ||
      (navigator.maxTouchPoints || 0) > 0 ||
      window.matchMedia('(pointer: coarse)').matches);

  // Unified normalized state consumed by physics
  const state = {
    throttle: 0,
    brake: 0,
    steer: 0,
    drift: false
  };

  // Raw digital input states
  const keyActions = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    drift: false
  };

  // PointerId -> actionName for rock-solid multi-touch simultaneous pressing
  const activePointers = new Map();

  // Gyroscope state
  let controlMode = 'touch'; // 'touch' | 'gyro'
  let gyroListening = false;
  let gyroHasSample = false;
  let gyroNeedsCalibration = false;
  let gyroNeutralDeg = 0;
  let gyroLatestRawDeg = 0;
  let gyroTargetSteer = 0;
  let gyroSmoothedSteer = 0;
  let gyroProbeTimer = null;
  let toastTimer = null;

  // Contextual idle fade state
  let lastActivityAt = performance.now();
  let isIdleFaded = false;

  // Portrait hint dismissal
  let portraitDismissed = false;

  function showToast(message) {
    if (!gyroToastEl) return;
    gyroToastEl.textContent = message;
    gyroToastEl.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      gyroToastEl.classList.remove('is-visible');
    }, 2600);
  }

  function wakeControls() {
    lastActivityAt = performance.now();
    if (isIdleFaded && controlsRoot) {
      isIdleFaded = false;
      controlsRoot.classList.remove('is-idle');
    }
  }

  function getPointerCounts() {
    const counts = { forward: 0, backward: 0, left: 0, right: 0, drift: 0 };
    activePointers.forEach((action) => {
      if (action in counts) counts[action] += 1;
    });
    return counts;
  }

  function syncButtonVisuals() {
    const pCounts = getPointerCounts();
    Object.entries(buttons).forEach(([action, el]) => {
      if (!el) return;
      const isPressed = Boolean(keyActions[action]) || pCounts[action] > 0;
      el.classList.toggle('is-active', isPressed);
    });
  }

  function clearAllInputs() {
    Object.keys(keyActions).forEach((k) => {
      keyActions[k] = false;
    });
    activePointers.clear();
    syncButtonVisuals();
  }

  // --- Portrait Orientation Hint ---
  function updatePortraitHint() {
    if (!portraitHintEl) return;
    const isPortrait = window.innerHeight > window.innerWidth && window.innerWidth < 768;
    if (!isPortrait) {
      // Auto-clear dismissal once user rotates back to landscape
      portraitDismissed = false;
    }
    const shouldShow = isTouchCapable && isPortrait && !portraitDismissed;
    portraitHintEl.classList.toggle('is-visible', shouldShow);
    portraitHintEl.setAttribute('aria-hidden', shouldShow ? 'false' : 'true');
  }

  function onDismissPortrait() {
    portraitDismissed = true;
    updatePortraitHint();
  }

  // --- Keyboard Listeners ---
  const keyMap = {
    ArrowUp: 'forward',
    KeyW: 'forward',
    ArrowDown: 'backward',
    KeyS: 'backward',
    ArrowLeft: 'left',
    KeyA: 'left',
    ArrowRight: 'right',
    KeyD: 'right',
    Space: 'drift'
  };

  function onKeyDown(e) {
    if (e.code === 'KeyR') {
      wakeControls();
      if (onReset) onReset();
      return;
    }
    const action = keyMap[e.code];
    if (action) {
      e.preventDefault();
      wakeControls();
      keyActions[action] = true;
      syncButtonVisuals();
    }
  }

  function onKeyUp(e) {
    const action = keyMap[e.code];
    if (action) {
      keyActions[action] = false;
      syncButtonVisuals();
    }
  }

  // --- Multi-Touch Pointer Handlers ---
  const pointerListeners = [];

  Object.entries(buttons).forEach(([action, btn]) => {
    if (!btn) return;

    const onPointerDown = (e) => {
      e.preventDefault();
      wakeControls();
      activePointers.set(e.pointerId, action);
      try {
        if (typeof btn.setPointerCapture === 'function') {
          btn.setPointerCapture(e.pointerId);
        }
      } catch {
        // Ignore if pointer capture is unsupported for synthetic events
      }
      if (navigator.vibrate && e.pointerType === 'touch') {
        try {
          navigator.vibrate(8);
        } catch {
          // Ignore vibration restrictions
        }
      }
      syncButtonVisuals();
    };

    const releasePointer = (e) => {
      if (activePointers.has(e.pointerId)) {
        activePointers.delete(e.pointerId);
        syncButtonVisuals();
      }
    };

    const onPointerLeave = (e) => {
      const hasCapture =
        typeof btn.hasPointerCapture === 'function' && btn.hasPointerCapture(e.pointerId);
      if (!hasCapture) {
        releasePointer(e);
      }
    };

    const onContextMenu = (e) => e.preventDefault();

    btn.addEventListener('pointerdown', onPointerDown, { passive: false });
    btn.addEventListener('pointerup', releasePointer);
    btn.addEventListener('pointercancel', releasePointer);
    btn.addEventListener('lostpointercapture', releasePointer);
    btn.addEventListener('pointerleave', onPointerLeave);
    btn.addEventListener('contextmenu', onContextMenu);

    pointerListeners.push(() => {
      btn.removeEventListener('pointerdown', onPointerDown);
      btn.removeEventListener('pointerup', releasePointer);
      btn.removeEventListener('pointercancel', releasePointer);
      btn.removeEventListener('lostpointercapture', releasePointer);
      btn.removeEventListener('pointerleave', onPointerLeave);
      btn.removeEventListener('contextmenu', onContextMenu);
    });
  });

  // Wake idle fade if user taps anywhere on viewport
  function onDocumentPointerDown() {
    wakeControls();
  }

  // --- Gyroscope Opt-In Controller ---
  function onDeviceOrientation(event) {
    const rawTilt = readOrientedTiltDeg(event);
    if (rawTilt === null || Number.isNaN(rawTilt)) return;

    gyroLatestRawDeg = rawTilt;
    if (!gyroHasSample || gyroNeedsCalibration) {
      gyroNeutralDeg = rawTilt;
      gyroHasSample = true;
      gyroNeedsCalibration = false;
      if (gyroProbeTimer) {
        clearTimeout(gyroProbeTimer);
        gyroProbeTimer = null;
      }
    }

    const relativeDeg = normalizeAngleDeg(rawTilt - gyroNeutralDeg);
    const absDeg = Math.abs(relativeDeg);

    if (absDeg <= GYRO_CONFIG.deadzoneDeg) {
      gyroTargetSteer = 0;
    } else {
      const activeSpan = GYRO_CONFIG.maxTiltDeg - GYRO_CONFIG.deadzoneDeg;
      const magnitude = THREE.MathUtils.clamp(
        (absDeg - GYRO_CONFIG.deadzoneDeg) / activeSpan,
        0,
        1
      );
      gyroTargetSteer = Math.sign(relativeDeg) * magnitude;
    }
  }

  function setGyroActive(active) {
    if (active) {
      controlMode = 'gyro';
      gyroHasSample = false;
      gyroNeedsCalibration = true;
      gyroTargetSteer = 0;
      gyroSmoothedSteer = 0;

      if (!gyroListening) {
        window.addEventListener('deviceorientation', onDeviceOrientation);
        gyroListening = true;
      }

      if (gyroProbeTimer) clearTimeout(gyroProbeTimer);
      gyroProbeTimer = setTimeout(() => {
        if (controlMode === 'gyro' && !gyroHasSample) {
          setGyroActive(false);
          showToast('Sin sensor de inclinación disponible — modo Táctil activo');
        }
      }, GYRO_CONFIG.sensorProbeMs);
    } else {
      controlMode = 'touch';
      gyroTargetSteer = 0;
      gyroSmoothedSteer = 0;
      if (gyroProbeTimer) {
        clearTimeout(gyroProbeTimer);
        gyroProbeTimer = null;
      }
      if (gyroListening) {
        window.removeEventListener('deviceorientation', onDeviceOrientation);
        gyroListening = false;
      }
    }

    if (controlsRoot) {
      controlsRoot.classList.toggle('is-gyro-mode', controlMode === 'gyro');
    }
    if (modeToggleBtn) {
      modeToggleBtn.setAttribute('aria-pressed', controlMode === 'gyro' ? 'true' : 'false');
    }
    if (modeLabelEl) {
      modeLabelEl.textContent = controlMode === 'gyro' ? 'Control: Giroscopio' : 'Control: Táctil';
    }
    if (recalibrateBtn) {
      recalibrateBtn.classList.toggle('hidden', controlMode !== 'gyro');
    }
    wakeControls();
  }

  async function onToggleMode() {
    wakeControls();
    if (controlMode === 'gyro') {
      setGyroActive(false);
      showToast('Control Táctil activado');
      return;
    }

    if (typeof window.DeviceOrientationEvent === 'undefined') {
      showToast('Giroscopio no soportado en este navegador');
      return;
    }

    if (typeof window.DeviceOrientationEvent.requestPermission === 'function') {
      try {
        const result = await window.DeviceOrientationEvent.requestPermission();
        if (result !== 'granted') {
          showToast('Permiso de giroscopio denegado — modo Táctil activo');
          return;
        }
      } catch {
        showToast('No se pudo activar el giroscopio — modo Táctil activo');
        return;
      }
    }

    setGyroActive(true);
    showToast('Giroscopio calibrado en posición actual');
  }

  function onRecalibrate() {
    wakeControls();
    if (controlMode !== 'gyro') return;
    if (gyroHasSample) {
      gyroNeutralDeg = gyroLatestRawDeg;
      gyroTargetSteer = 0;
      gyroSmoothedSteer = 0;
    } else {
      gyroNeedsCalibration = true;
    }
    showToast('Punto neutro recalibrado');
  }

  function onResetClick() {
    wakeControls();
    if (onReset) onReset();
  }

  function onOrientationChange() {
    updatePortraitHint();
    if (controlMode === 'gyro') {
      gyroNeedsCalibration = true;
    }
  }

  // Bind global listeners
  window.addEventListener('keydown', onKeyDown, { passive: false });
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', clearAllInputs);
  window.addEventListener('resize', updatePortraitHint);
  window.addEventListener('orientationchange', onOrientationChange);
  document.addEventListener('pointerdown', onDocumentPointerDown, { passive: true });

  if (modeToggleBtn) modeToggleBtn.addEventListener('click', onToggleMode);
  if (recalibrateBtn) recalibrateBtn.addEventListener('click', onRecalibrate);
  if (resetBtn) resetBtn.addEventListener('click', onResetClick);
  if (portraitDismissBtn) portraitDismissBtn.addEventListener('click', onDismissPortrait);

  updatePortraitHint();

  /**
   * Computes the unified normalized input vector [-1, 1] for this frame
   * and updates contextual idle fade when stationary on touch devices.
   */
  function sample(delta, vehicleSpeed) {
    const pCounts = getPointerCounts();

    const throttleActive = keyActions.forward || pCounts.forward > 0;
    const brakeActive = keyActions.backward || pCounts.backward > 0;
    const leftActive = keyActions.left || pCounts.left > 0;
    const rightActive = keyActions.right || pCounts.right > 0;
    const driftActive = keyActions.drift || pCounts.drift > 0;

    state.throttle = throttleActive ? 1 : 0;
    state.brake = brakeActive ? 1 : 0;
    state.drift = driftActive;

    const digitalSteer = (leftActive ? 1 : 0) - (rightActive ? 1 : 0);

    if (controlMode === 'gyro' && gyroHasSample && digitalSteer === 0) {
      gyroSmoothedSteer = THREE.MathUtils.lerp(
        gyroSmoothedSteer,
        gyroTargetSteer,
        1 - Math.exp(-GYRO_CONFIG.smoothingRate * delta)
      );
      state.steer = THREE.MathUtils.clamp(gyroSmoothedSteer, -1, 1);
    } else {
      state.steer = digitalSteer;
    }

    // Idle fade on touch devices after 3.5s stationary with no touch input
    const anyTouchOrKey =
      throttleActive || brakeActive || leftActive || rightActive || driftActive;
    if (anyTouchOrKey || Math.abs(vehicleSpeed) >= 0.15) {
      wakeControls();
    } else if (
      isTouchCapable &&
      !isIdleFaded &&
      controlsRoot &&
      performance.now() - lastActivityAt >= IDLE_FADE_MS
    ) {
      isIdleFaded = true;
      controlsRoot.classList.add('is-idle');
    }

    return state;
  }

  function dispose() {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', clearAllInputs);
    window.removeEventListener('resize', updatePortraitHint);
    window.removeEventListener('orientationchange', onOrientationChange);
    document.removeEventListener('pointerdown', onDocumentPointerDown);

    if (gyroListening) {
      window.removeEventListener('deviceorientation', onDeviceOrientation);
      gyroListening = false;
    }
    if (gyroProbeTimer) clearTimeout(gyroProbeTimer);
    if (toastTimer) clearTimeout(toastTimer);

    pointerListeners.forEach((unlisten) => unlisten());
    if (modeToggleBtn) modeToggleBtn.removeEventListener('click', onToggleMode);
    if (recalibrateBtn) recalibrateBtn.removeEventListener('click', onRecalibrate);
    if (resetBtn) resetBtn.removeEventListener('click', onResetClick);
    if (portraitDismissBtn) portraitDismissBtn.removeEventListener('click', onDismissPortrait);

    clearAllInputs();
  }

  return {
    sample,
    clearAllInputs,
    dispose
  };
}
