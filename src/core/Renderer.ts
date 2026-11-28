import * as THREE from 'three';

export function createRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });

  // 1.5 instead of 2: on retina screens that's ~44% fewer pixels to shade
  // for a barely visible loss of sharpness (antialiasing stays on).
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // AgX keeps bright, saturated colours (sky, grass, sea) from clipping into
  // flat neon and rolls highlights off like a camera would.
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.7;
  renderer.shadowMap.enabled = true;
  // PCFSoftShadowMap is deprecated in r183; PCF + shadow.radius gives soft edges.
  renderer.shadowMap.type = THREE.PCFShadowMap;

  return renderer;
}

export function attachResizeHandler(
  renderer: THREE.WebGLRenderer,
  camera: THREE.PerspectiveCamera,
): () => void {
  const onResize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };

  window.addEventListener('resize', onResize);
  return () => window.removeEventListener('resize', onResize);
}
