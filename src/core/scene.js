import * as THREE from 'three';

/**
 * Studio scene configuration and GPU guardrails.
 */
export const SCENE_CONFIG = {
  maxPixelRatio: 1.5,
  backgroundColor: '#f3ede4',
  fogDensity: 0.0115,
  baseFov: 42
};

/**
 * Generates a subtle, warm matte studio floor texture with fine architectural
 * grid lines so motion, speed, and heading changes remain immediately legible.
 */
function createStudioFloorTexture(trackDisposable) {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#efe7dc';
  ctx.fillRect(0, 0, size, size);

  // Subtle organic grain noise for tactile matte feel
  ctx.fillStyle = 'rgba(120, 105, 88, 0.025)';
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillRect(x, y, 2, 2);
  }

  // Fine sub-grid lines
  ctx.strokeStyle = 'rgba(148, 133, 114, 0.16)';
  ctx.lineWidth = 2;
  const step = size / 4;
  for (let i = 0; i <= 4; i++) {
    const pos = i * step;
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, pos);
    ctx.lineTo(size, pos);
    ctx.stroke();
  }

  // Major tile border accent
  ctx.strokeStyle = 'rgba(130, 114, 95, 0.28)';
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, size, size);

  // Tiny architectural crosshairs at tile intersections
  ctx.fillStyle = 'rgba(185, 28, 28, 0.35)';
  ctx.fillRect(0, 0, 8, 8);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(90, 90);
  texture.anisotropy = 4;
  texture.colorSpace = THREE.SRGBColorSpace;
  return trackDisposable(texture);
}

/**
 * Initializes the Three.js studio scene, lighting, floor, camera, and WebGLRenderer.
 * Returns null if WebGL context creation fails (after revealing the fallback UI).
 */
export function createStudioScene({ container, fallbackEl }) {
  const disposables = [];
  const trackDisposable = (resource) => {
    if (resource) disposables.push(resource);
    return resource;
  };

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SCENE_CONFIG.backgroundColor);
  scene.fog = new THREE.FogExp2(SCENE_CONFIG.backgroundColor, SCENE_CONFIG.fogDensity);

  const camera = new THREE.PerspectiveCamera(
    SCENE_CONFIG.baseFov,
    window.innerWidth / Math.max(window.innerHeight, 1),
    0.1,
    220
  );

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance'
    });
  } catch {
    if (fallbackEl) fallbackEl.classList.remove('hidden');
    return null;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, SCENE_CONFIG.maxPixelRatio));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  container.appendChild(renderer.domElement);

  // Hemisphere ambient fill (warm studio ceiling + earthy floor bounce)
  const hemiLight = new THREE.HemisphereLight('#fffbf5', '#d6c8b6', 0.92);
  hemiLight.position.set(0, 30, 0);
  scene.add(hemiLight);

  // Warm key directional light with crisp soft shadows
  const dirLight = new THREE.DirectionalLight('#fff6ea', 1.65);
  dirLight.position.set(18, 28, 16);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 1024;
  dirLight.shadow.mapSize.height = 1024;
  dirLight.shadow.camera.near = 2;
  dirLight.shadow.camera.far = 90;
  const shadowSpan = 24;
  dirLight.shadow.camera.left = -shadowSpan;
  dirLight.shadow.camera.right = shadowSpan;
  dirLight.shadow.camera.top = shadowSpan;
  dirLight.shadow.camera.bottom = -shadowSpan;
  dirLight.shadow.bias = -0.0005;
  scene.add(dirLight);
  scene.add(dirLight.target);

  // Expansive unobstructed studio ground plane
  const floorTexture = createStudioFloorTexture(trackDisposable);
  const floorGeo = trackDisposable(new THREE.PlaneGeometry(900, 900));
  const floorMat = trackDisposable(
    new THREE.MeshStandardMaterial({
      map: floorTexture,
      roughness: 0.92,
      metalness: 0.02
    })
  );

  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  function updateShadowFollow(targetPos) {
    dirLight.position.set(targetPos.x + 18, 28, targetPos.z + 16);
    dirLight.target.position.copy(targetPos);
    dirLight.target.updateMatrixWorld();
  }

  function resize() {
    camera.aspect = window.innerWidth / Math.max(window.innerHeight, 1);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, SCENE_CONFIG.maxPixelRatio));
    renderer.setSize(window.innerWidth, window.innerHeight);
  }

  function render() {
    renderer.render(scene, camera);
  }

  function dispose() {
    disposables.forEach((res) => {
      if (res && typeof res.dispose === 'function') res.dispose();
    });
    disposables.length = 0;
    if (renderer.domElement && renderer.domElement.parentNode === container) {
      container.removeChild(renderer.domElement);
    }
    renderer.dispose();
  }

  return {
    scene,
    camera,
    renderer,
    trackDisposable,
    updateShadowFollow,
    resize,
    render,
    dispose
  };
}
