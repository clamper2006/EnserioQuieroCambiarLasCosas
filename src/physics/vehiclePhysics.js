import * as THREE from 'three';

/**
 * Decoupled vehicle simulation constants and deterministic delta bounds.
 */
export const PHYSICS_CONFIG = {
  maxDelta: 0.05,
  maxForwardSpeed: 34.0,
  maxReverseSpeed: 11.0,
  acceleration: 24.0,
  brakingForce: 38.0,
  rollingFriction: 5.5,
  handbrakeDrag: 14.0,
  maxSteerAngle: 0.52,
  steerResponse: 9.5,
  turnRate: 2.35,
  pitchSensitivity: 0.0024,
  rollSensitivity: 0.032,
  displayTopKmh: 315
};

/**
 * Creates a fresh mutable vehicle physical state.
 */
export function createVehicleState() {
  return {
    position: new THREE.Vector3(0, 0, 0),
    heading: Math.PI * 0.25,
    speed: 0,
    steerAngle: 0,
    chassisPitch: 0,
    chassisRoll: 0
  };
}

/**
 * Resets vehicle physical state back to the studio origin.
 */
export function resetVehicleState(carState) {
  carState.position.set(0, 0, 0);
  carState.heading = Math.PI * 0.25;
  carState.speed = 0;
  carState.steerAngle = 0;
  carState.chassisPitch = 0;
  carState.chassisRoll = 0;
}

/**
 * Object-pooled tire skid mark emitter (zero runtime allocations / draw-call bloat).
 */
export function createSkidPool(scene, maxMarks = 90) {
  const geo = new THREE.PlaneGeometry(0.28, 0.55);
  geo.rotateX(-Math.PI / 2);

  const pool = [];
  let index = 0;
  let timer = 0;

  for (let i = 0; i < maxMarks; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: '#292524',
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    scene.add(mesh);
    pool.push({ mesh, mat, life: 0 });
  }

  function spawnPair(pos, heading, intensity) {
    const sin = Math.sin(heading);
    const cos = Math.cos(heading);
    const offsets = [-0.92, 0.92];

    for (let i = 0; i < offsets.length; i++) {
      const lat = offsets[i];
      const item = pool[index];
      index = (index + 1) % maxMarks;

      const worldX = pos.x + lat * cos - 1.35 * sin;
      const worldZ = pos.z - lat * sin - 1.35 * cos;

      item.mesh.position.set(worldX, 0.012, worldZ);
      item.mesh.rotation.y = heading;
      item.mesh.visible = true;
      item.life = 1.0;
      item.mat.opacity = Math.min(0.32, intensity * 0.32);
    }
  }

  function update(delta, pos, heading, isSliding, intensity) {
    if (isSliding) {
      timer += delta;
      if (timer >= 0.035) {
        timer = 0;
        spawnPair(pos, heading, intensity);
      }
    }

    for (let i = 0; i < maxMarks; i++) {
      const item = pool[i];
      if (!item.mesh.visible) continue;
      item.life -= delta * 0.45;
      if (item.life <= 0) {
        item.mesh.visible = false;
        item.mat.opacity = 0;
      } else {
        item.mat.opacity = item.life * 0.28;
      }
    }
  }

  function reset() {
    timer = 0;
    for (let i = 0; i < maxMarks; i++) {
      pool[i].mesh.visible = false;
      pool[i].life = 0;
      pool[i].mat.opacity = 0;
    }
  }

  function dispose() {
    for (let i = 0; i < maxMarks; i++) {
      scene.remove(pool[i].mesh);
      pool[i].mat.dispose();
    }
    geo.dispose();
    pool.length = 0;
  }

  return { update, reset, dispose };
}

/**
 * Advances vehicle physics by a strictly bounded delta using the normalized input channel:
 * - input.throttle: [0, 1]
 * - input.brake:    [0, 1]
 * - input.steer:    [-1, 1] (+1 left, -1 right)
 * - input.drift:    boolean
 */
export function updatePhysics(rawDelta, input, carState, skidPool) {
  const delta = Math.min(Math.max(rawDelta, 0), PHYSICS_CONFIG.maxDelta);
  const P = PHYSICS_CONFIG;
  const prevSpeed = carState.speed;

  const throttle = THREE.MathUtils.clamp(input.throttle || 0, 0, 1);
  const brake = THREE.MathUtils.clamp(input.brake || 0, 0, 1);
  const steerInput = THREE.MathUtils.clamp(input.steer || 0, -1, 1);
  const handbrake = Boolean(input.drift);

  // 1. Longitudinal acceleration, braking, reverse & rolling resistance
  if (throttle > 0.01 && brake <= 0.01) {
    if (carState.speed < 0) {
      carState.speed += P.brakingForce * throttle * delta;
    } else {
      carState.speed += P.acceleration * throttle * delta;
    }
  } else if (brake > 0.01) {
    if (carState.speed > 0.5) {
      carState.speed -= P.brakingForce * brake * delta;
    } else {
      carState.speed -= P.acceleration * 0.65 * brake * delta;
    }
  } else {
    const drag = handbrake ? P.handbrakeDrag : P.rollingFriction;
    if (Math.abs(carState.speed) <= drag * delta) {
      carState.speed = 0;
    } else {
      carState.speed -= Math.sign(carState.speed) * drag * delta;
    }
  }

  if (handbrake && Math.abs(carState.speed) > 0.1) {
    carState.speed -= Math.sign(carState.speed) * P.handbrakeDrag * delta;
  }

  carState.speed = THREE.MathUtils.clamp(
    carState.speed,
    -P.maxReverseSpeed,
    P.maxForwardSpeed
  );

  // 2. Speed-sensitive steering response
  const speedRatio = Math.min(Math.abs(carState.speed) / P.maxForwardSpeed, 1);
  const effectiveMaxSteer = P.maxSteerAngle * (1 - speedRatio * 0.34);
  const targetSteer = steerInput * effectiveMaxSteer;

  carState.steerAngle = THREE.MathUtils.lerp(
    carState.steerAngle,
    targetSteer,
    1 - Math.exp(-P.steerResponse * delta)
  );

  // 3. Heading & planar position integration
  const speedFactor = THREE.MathUtils.clamp(Math.abs(carState.speed) / 6.0, 0, 1);
  const reverseInvert = carState.speed >= 0 ? 1 : -1;
  const driftBoost = handbrake && Math.abs(carState.speed) > 8 ? 1.32 : 1.0;

  carState.heading +=
    carState.steerAngle * P.turnRate * speedFactor * reverseInvert * driftBoost * delta;

  carState.position.x += Math.sin(carState.heading) * carState.speed * delta;
  carState.position.z += Math.cos(carState.heading) * carState.speed * delta;

  // 4. Sprung chassis suspension dynamics (pitch + roll)
  const longitudinalAccel = (carState.speed - prevSpeed) / Math.max(delta, 0.001);
  const targetPitch = THREE.MathUtils.clamp(
    -longitudinalAccel * P.pitchSensitivity,
    -0.045,
    0.055
  );
  const targetRoll = THREE.MathUtils.clamp(
    -carState.steerAngle * speedRatio * P.rollSensitivity * 1.8,
    -0.065,
    0.065
  );

  carState.chassisPitch = THREE.MathUtils.lerp(
    carState.chassisPitch,
    targetPitch,
    1 - Math.exp(-12 * delta)
  );
  carState.chassisRoll = THREE.MathUtils.lerp(
    carState.chassisRoll,
    targetRoll,
    1 - Math.exp(-10 * delta)
  );

  // 5. Tire skid mark emission
  const lateralLoad = Math.abs(carState.steerAngle) * speedRatio;
  const isSliding = (handbrake && Math.abs(carState.speed) > 9) || lateralLoad > 0.24;
  if (skidPool) {
    skidPool.update(delta, carState.position, carState.heading, isSliding, lateralLoad * 2.2);
  }

  return {
    delta,
    speedRatio,
    isBraking: brake > 0.05 || handbrake,
    kmh: Math.round((Math.abs(carState.speed) / P.maxForwardSpeed) * P.displayTopKmh)
  };
}
