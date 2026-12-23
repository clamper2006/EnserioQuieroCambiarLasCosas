import * as THREE from 'three';

/**
 * Procedural 3D Formula 1 Monoposto (SF-26) with hierarchical suspension,
 * front steering pivots, spinning wheels, and animated DRS flap.
 */
export function createFormula1Car(scene) {
  const disposables = [];
  const track = (res) => {
    if (res) disposables.push(res);
    return res;
  };

  const rig = {
    root: new THREE.Group(),
    chassis: new THREE.Group(),
    frontLeftPivot: new THREE.Group(),
    frontRightPivot: new THREE.Group(),
    drsFlap: null,
    drsAngle: 0.35,
    wheels: []
  };

  // Shared low-poly faceted PBR materials
  const crimsonMat = track(
    new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.28,
      metalness: 0.18,
      flatShading: true
    })
  );

  const darkCrimsonMat = track(
    new THREE.MeshStandardMaterial({
      color: '#991b1b',
      roughness: 0.35,
      metalness: 0.2,
      flatShading: true
    })
  );

  const carbonMat = track(
    new THREE.MeshStandardMaterial({
      color: '#1c1917',
      roughness: 0.65,
      metalness: 0.15,
      flatShading: true
    })
  );

  const accentWhiteMat = track(
    new THREE.MeshStandardMaterial({
      color: '#fafaf9',
      roughness: 0.3,
      metalness: 0.1,
      flatShading: true
    })
  );

  const goldRimMat = track(
    new THREE.MeshStandardMaterial({
      color: '#eab308',
      roughness: 0.32,
      metalness: 0.65
    })
  );

  const tireMat = track(
    new THREE.MeshStandardMaterial({
      color: '#18181b',
      roughness: 0.85,
      metalness: 0.05
    })
  );

  const visorMat = track(
    new THREE.MeshStandardMaterial({
      color: '#090d16',
      roughness: 0.1,
      metalness: 0.9
    })
  );

  const { chassis } = rig;

  // 1. Floor Plank / Diffuser Undertray
  const undertray = new THREE.Mesh(
    track(new THREE.BoxGeometry(1.55, 0.08, 3.6)),
    carbonMat
  );
  undertray.position.set(0, 0.24, -0.05);
  undertray.castShadow = true;
  undertray.receiveShadow = true;
  chassis.add(undertray);

  // 2. Main Monocoque Survival Cell
  const monocoque = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.76, 0.42, 2.2)),
    crimsonMat
  );
  monocoque.position.set(0, 0.46, 0.15);
  monocoque.castShadow = true;
  chassis.add(monocoque);

  // 3. Tapered Nose Cone (+Z)
  const noseGeo = track(new THREE.CylinderGeometry(0.16, 0.36, 1.55, 6));
  noseGeo.rotateX(Math.PI / 2);
  const nose = new THREE.Mesh(noseGeo, crimsonMat);
  nose.scale.set(1.05, 0.62, 1.0);
  nose.position.set(0, 0.39, 1.95);
  nose.castShadow = true;
  chassis.add(nose);

  const noseStripe = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.24, 0.03, 1.35)),
    accentWhiteMat
  );
  noseStripe.position.set(0, 0.51, 1.82);
  chassis.add(noseStripe);

  // 4. Sculpted Sidepods
  const sidepodGeo = track(new THREE.BoxGeometry(0.46, 0.36, 1.65));
  const intakeGeo = track(new THREE.BoxGeometry(0.38, 0.24, 0.12));
  const finGeo = track(new THREE.BoxGeometry(0.05, 0.26, 0.65));

  [-1, 1].forEach((side) => {
    const sidepod = new THREE.Mesh(sidepodGeo, crimsonMat);
    sidepod.position.set(side * 0.56, 0.44, -0.2);
    sidepod.castShadow = true;
    chassis.add(sidepod);

    const intake = new THREE.Mesh(intakeGeo, carbonMat);
    intake.position.set(side * 0.56, 0.47, 0.62);
    chassis.add(intake);

    const fin = new THREE.Mesh(finGeo, darkCrimsonMat);
    fin.position.set(side * 0.78, 0.38, 0.35);
    chassis.add(fin);
  });

  // 5. Engine Cover & Shark Fin (-Z)
  const engineCover = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.54, 0.44, 1.55)),
    crimsonMat
  );
  engineCover.position.set(0, 0.56, -0.95);
  engineCover.castShadow = true;
  chassis.add(engineCover);

  const airbox = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.32, 0.26, 0.55)),
    darkCrimsonMat
  );
  airbox.position.set(0, 0.84, -0.45);
  airbox.castShadow = true;
  chassis.add(airbox);

  const sharkFin = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.04, 0.28, 0.95)),
    accentWhiteMat
  );
  sharkFin.position.set(0, 0.84, -1.15);
  chassis.add(sharkFin);

  // 6. Cockpit Halo & Driver Helmet
  const haloBar = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.28, 0.032, 6, 16, Math.PI)),
    carbonMat
  );
  haloBar.rotation.x = Math.PI / 2;
  haloBar.position.set(0, 0.73, 0.22);
  chassis.add(haloBar);

  const haloPillar = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.045, 0.16, 0.06)),
    carbonMat
  );
  haloPillar.position.set(0, 0.67, 0.49);
  haloPillar.rotation.x = -0.35;
  chassis.add(haloPillar);

  const helmet = new THREE.Mesh(
    track(new THREE.IcosahedronGeometry(0.16, 1)),
    accentWhiteMat
  );
  helmet.position.set(0, 0.69, 0.08);
  chassis.add(helmet);

  const visor = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.23, 0.07, 0.14)),
    visorMat
  );
  visor.position.set(0, 0.7, 0.18);
  chassis.add(visor);

  // 7. Multi-Element Front Wing (+Z)
  const frontMainPlane = new THREE.Mesh(
    track(new THREE.BoxGeometry(1.92, 0.05, 0.46)),
    carbonMat
  );
  frontMainPlane.position.set(0, 0.22, 2.55);
  frontMainPlane.castShadow = true;
  chassis.add(frontMainPlane);

  const frontFlap = new THREE.Mesh(
    track(new THREE.BoxGeometry(1.86, 0.04, 0.24)),
    crimsonMat
  );
  frontFlap.position.set(0, 0.27, 2.46);
  frontFlap.rotation.x = 0.22;
  chassis.add(frontFlap);

  const frontEndplateGeo = track(new THREE.BoxGeometry(0.04, 0.24, 0.54));
  [-0.96, 0.96].forEach((xPos) => {
    const endplate = new THREE.Mesh(frontEndplateGeo, crimsonMat);
    endplate.position.set(xPos, 0.3, 2.54);
    endplate.castShadow = true;
    chassis.add(endplate);
  });

  // 8. High-Downforce Rear Wing & Active DRS Flap (-Z)
  const wingPylon = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.06, 0.46, 0.28)),
    carbonMat
  );
  wingPylon.position.set(0, 0.76, -1.85);
  chassis.add(wingPylon);

  const rearMainPlane = new THREE.Mesh(
    track(new THREE.BoxGeometry(1.42, 0.06, 0.42)),
    carbonMat
  );
  rearMainPlane.position.set(0, 0.98, -1.92);
  rearMainPlane.rotation.x = 0.14;
  rearMainPlane.castShadow = true;
  chassis.add(rearMainPlane);

  const drsFlap = new THREE.Mesh(
    track(new THREE.BoxGeometry(1.4, 0.05, 0.22)),
    crimsonMat
  );
  drsFlap.position.set(0, 1.08, -2.02);
  drsFlap.rotation.x = rig.drsAngle;
  chassis.add(drsFlap);
  rig.drsFlap = drsFlap;

  const rearEndplateGeo = track(new THREE.BoxGeometry(0.04, 0.48, 0.56));
  [-0.72, 0.72].forEach((xPos) => {
    const rearEndplate = new THREE.Mesh(rearEndplateGeo, crimsonMat);
    rearEndplate.position.set(xPos, 0.92, -1.92);
    rearEndplate.castShadow = true;
    chassis.add(rearEndplate);
  });

  // 9. Suspension Wishbones
  const wishboneGeo = track(new THREE.BoxGeometry(0.65, 0.04, 0.12));
  [
    { x: 0.55, y: 0.36, z: 1.55 },
    { x: -0.55, y: 0.36, z: 1.55 },
    { x: 0.55, y: 0.36, z: -1.35 },
    { x: -0.55, y: 0.36, z: -1.35 }
  ].forEach((wb) => {
    const arm = new THREE.Mesh(wishboneGeo, carbonMat);
    arm.position.set(wb.x, wb.y, wb.z);
    chassis.add(arm);
  });

  // Exhaust tailpipe
  const exhaust = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.06, 0.07, 0.25, 8)),
    carbonMat
  );
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(0, 0.52, -1.78);
  chassis.add(exhaust);

  rig.root.add(chassis);

  // 10. Four Wheel Assemblies (Shared Geometries per Axle)
  const frontTireGeo = track(new THREE.CylinderGeometry(0.34, 0.34, 0.32, 20));
  frontTireGeo.rotateZ(Math.PI / 2);
  const frontRimGeo = track(new THREE.CylinderGeometry(0.34 * 0.56, 0.34 * 0.56, 0.335, 12));
  frontRimGeo.rotateZ(Math.PI / 2);
  const frontSpokeGeo = track(new THREE.BoxGeometry(0.345, 0.34 * 0.95, 0.06));

  const rearTireGeo = track(new THREE.CylinderGeometry(0.37, 0.37, 0.42, 20));
  rearTireGeo.rotateZ(Math.PI / 2);
  const rearRimGeo = track(new THREE.CylinderGeometry(0.37 * 0.56, 0.37 * 0.56, 0.435, 12));
  rearRimGeo.rotateZ(Math.PI / 2);
  const rearSpokeGeo = track(new THREE.BoxGeometry(0.445, 0.37 * 0.95, 0.06));

  function createWheel(isRear) {
    const wheelGroup = new THREE.Group();
    const radius = isRear ? 0.37 : 0.34;
    const tire = new THREE.Mesh(isRear ? rearTireGeo : frontTireGeo, tireMat);
    tire.castShadow = true;
    tire.receiveShadow = true;
    wheelGroup.add(tire);

    const rim = new THREE.Mesh(isRear ? rearRimGeo : frontRimGeo, goldRimMat);
    wheelGroup.add(rim);

    const spoke = new THREE.Mesh(isRear ? rearSpokeGeo : frontSpokeGeo, carbonMat);
    wheelGroup.add(spoke);

    rig.wheels.push({ mesh: wheelGroup, radius });
    return wheelGroup;
  }

  rig.frontLeftPivot.position.set(0.88, 0.34, 1.55);
  rig.frontLeftPivot.add(createWheel(false));
  rig.root.add(rig.frontLeftPivot);

  rig.frontRightPivot.position.set(-0.88, 0.34, 1.55);
  rig.frontRightPivot.add(createWheel(false));
  rig.root.add(rig.frontRightPivot);

  const rearLeft = createWheel(true);
  rearLeft.position.set(0.92, 0.37, -1.35);
  rig.root.add(rearLeft);

  const rearRight = createWheel(true);
  rearRight.position.set(-0.92, 0.37, -1.35);
  rig.root.add(rearRight);

  scene.add(rig.root);

  /**
   * Synchronizes visual rig transforms (position, heading, suspension pitch/roll,
   * steering pivots, wheel spin, and speed-activated DRS flap).
   */
  function syncVisuals(carState, delta, speedRatio, isBraking) {
    rig.root.position.copy(carState.position);
    rig.root.rotation.y = carState.heading;

    rig.chassis.rotation.x = carState.chassisPitch;
    rig.chassis.rotation.z = carState.chassisRoll;

    rig.frontLeftPivot.rotation.y = carState.steerAngle;
    rig.frontRightPivot.rotation.y = carState.steerAngle;

    for (let i = 0; i < rig.wheels.length; i++) {
      const w = rig.wheels[i];
      w.mesh.rotation.x += (carState.speed * delta) / w.radius;
    }

    // Active DRS flap opens smoothly above 72% top speed when not braking/cornering hard
    if (rig.drsFlap) {
      const drsOpen = speedRatio > 0.72 && !isBraking && Math.abs(carState.steerAngle) < 0.18;
      const targetDrs = drsOpen ? 0.04 : 0.35;
      rig.drsAngle = THREE.MathUtils.lerp(rig.drsAngle, targetDrs, 1 - Math.exp(-10 * delta));
      rig.drsFlap.rotation.x = rig.drsAngle;
    }
  }

  function dispose() {
    scene.remove(rig.root);
    disposables.forEach((res) => {
      if (res && typeof res.dispose === 'function') res.dispose();
    });
    disposables.length = 0;
  }

  return {
    rig,
    syncVisuals,
    dispose
  };
}
