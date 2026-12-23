import * as THREE from 'three';

const CAMERA_CONFIG = {
  baseFov: 42,
  maxFovBoost: 11,
  offset: new THREE.Vector3(11.5, 9.5, 13.5),
  lerpPos: 6.5,
  lerpLook: 10.0
};

/**
 * Exponentially damped chase camera with velocity-linked dynamic FOV.
 */
export function createChaseCamera(camera) {
  const state = {
    position: CAMERA_CONFIG.offset.clone(),
    lookTarget: new THREE.Vector3(0, 0.6, 0),
    currentFov: CAMERA_CONFIG.baseFov
  };

  function update(carState, delta, speedRatio) {
    const leadOffset = new THREE.Vector3(
      Math.sin(carState.heading) * (carState.speed * 0.14),
      0.75,
      Math.cos(carState.heading) * (carState.speed * 0.14)
    );
    const desiredLook = carState.position.clone().add(leadOffset);
    const desiredCamPos = carState.position.clone().add(CAMERA_CONFIG.offset);

    state.position.lerp(desiredCamPos, 1 - Math.exp(-CAMERA_CONFIG.lerpPos * delta));
    state.lookTarget.lerp(desiredLook, 1 - Math.exp(-CAMERA_CONFIG.lerpLook * delta));

    camera.position.copy(state.position);
    camera.lookAt(state.lookTarget);

    const targetFov = CAMERA_CONFIG.baseFov + speedRatio * CAMERA_CONFIG.maxFovBoost;
    if (Math.abs(targetFov - state.currentFov) > 0.01) {
      state.currentFov = THREE.MathUtils.lerp(
        state.currentFov,
        targetFov,
        1 - Math.exp(-5 * delta)
      );
      camera.fov = state.currentFov;
      camera.updateProjectionMatrix();
    }
  }

  function reset(carState) {
    state.position.copy(carState.position).add(CAMERA_CONFIG.offset);
    state.lookTarget.copy(carState.position).add(new THREE.Vector3(0, 0.75, 0));
    camera.position.copy(state.position);
    camera.lookAt(state.lookTarget);
  }

  return { update, reset };
}
