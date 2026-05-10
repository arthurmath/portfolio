import * as THREE from 'three';
import type { Updatable } from '../types';

// 256 is plenty for smooth sky reflections; bump to 512 if you want sharper cloud detail.
const ENV_MAP_SIZE = 256;

export class Sky implements Updatable {
  readonly mesh: THREE.Mesh;
  readonly texture: THREE.Texture;
  readonly environmentMap: THREE.CubeTexture;

  private readonly cubeRenderTarget: THREE.WebGLCubeRenderTarget;
  private readonly cubeCamera: THREE.CubeCamera;
  // Re-render the cube map for a few frames so the async texture has time to arrive.
  private warmupFrames = 4;

  constructor(
    private camera: THREE.Camera,
    private scene: THREE.Scene,
    private renderer: THREE.WebGLRenderer,
    initialColor: string = '#ffffff',
  ) {
    // 1. Load the texture for the cylinder mesh
    const textureLoader = new THREE.TextureLoader();
    this.texture = textureLoader.load('/images/sky_square.png', () => {
      // Force one extra update once the image actually lands on the GPU.
      this.warmupFrames = Math.max(this.warmupFrames, 1);
    });
    this.texture.colorSpace = THREE.SRGBColorSpace;

    // 2. Create the cylinder mesh
    const geo = new THREE.CylinderGeometry(400, 400, 600, 64, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      map: this.texture,
      side: THREE.BackSide,
      fog: false,
    });

    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.name = 'SkyCylinder';

    // 3. A live cube render target that captures the actual sky cylinder.
    //    The water shader samples this to produce physically correct reflections.
    this.cubeRenderTarget = new THREE.WebGLCubeRenderTarget(ENV_MAP_SIZE, {
      type: THREE.HalfFloatType,
      colorSpace: THREE.SRGBColorSpace,
    });
    // near = 1, far = 800 – large enough to reach the cylinder (radius 400).
    this.cubeCamera = new THREE.CubeCamera(1, 800, this.cubeRenderTarget);
    // Place the cube camera at the water surface so reflections sample the
    // correct horizon / sky direction.
    this.cubeCamera.position.set(0, 0.5, 0);
    scene.add(this.cubeCamera);

    this.environmentMap = this.cubeRenderTarget.texture;

    this.setBackgroundColor(initialColor);
    scene.environment = this.environmentMap;
  }

  setBackgroundColor(color: string): void {
    this.scene.background = new THREE.Color(color);
  }

  update(_delta: number, _elapsed: number): void {
    // Keep the cylinder centered on the camera so it can never be reached.
    this.mesh.position.copy(this.camera.position);

    if (this.warmupFrames > 0) {
      this.warmupFrames--;
      this.cubeCamera.update(this.renderer, this.scene);
    }
  }
}
