import * as THREE from 'three';
import type { Updatable } from '../types';

// 128 gives smooth gradients at 4× lower cost than 256; raise if you need sharper cloud detail.
const ENV_MAP_SIZE = 128;
// Render the cube map every Nth frame. 2 = half the cost with imperceptible lag.
const REFLECTION_UPDATE_INTERVAL = 2;

export class Sky implements Updatable {
  readonly mesh: THREE.Mesh;
  readonly texture: THREE.Texture;
  readonly environmentMap: THREE.CubeTexture;

  private readonly cubeRenderTarget: THREE.WebGLCubeRenderTarget;
  private readonly cubeCamera: THREE.CubeCamera;
  private frameIndex = 0;
  private readonly zenithColor: string;
  private readonly capMaterial: THREE.MeshBasicMaterial;

  constructor(
    private camera: THREE.Camera,
    private scene: THREE.Scene,
    private renderer: THREE.WebGLRenderer,
    initialColor: string = '#ffffff',
    cylinderRotation: number = 180,
  ) {
    this.zenithColor = initialColor;

    // 1. Load the texture for the cylinder mesh
    const textureLoader = new THREE.TextureLoader();
    this.texture = textureLoader.load('/images/sky_square.png', () => this.buildStaticEnvironment());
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
    this.mesh.rotation.y = cylinderRotation;

    // Cap closing the top of the cylinder. scene.background is not tone-mapped,
    // so seen through the open top it never matched the (tone-mapped) image.
    // A basic-material disc goes through the same pipeline as the cylinder.
    this.capMaterial = new THREE.MeshBasicMaterial({
      color: initialColor,
      side: THREE.DoubleSide,
      fog: false,
    });
    const cap = new THREE.Mesh(
      new THREE.CircleGeometry(400, 64).rotateX(Math.PI / 2),
      this.capMaterial,
    );
    cap.name = 'SkyCap';
    cap.position.y = 300;
    this.mesh.add(cap);

    // 3. A live cube render target used by the water shader for reflections.
    //    The cube camera is repositioned every frame to the mirror image of the
    //    main camera across the water plane (Y=0).  Because the water shader
    //    computes reflect(viewDir, normal) and samples this cube map, placing
    //    the cube camera at (cx, -cy, cz) makes the sampled direction
    //    correspond exactly to the correct planar-reflection ray — giving
    //    parallax-correct reflections of both sky and island geometry without
    //    any shader changes.
    this.cubeRenderTarget = new THREE.WebGLCubeRenderTarget(ENV_MAP_SIZE, {
      type: THREE.HalfFloatType,
      colorSpace: THREE.SRGBColorSpace,
    });
    // near = 0.5, far = 800 – covers both nearby island and distant cylinder.
    this.cubeCamera = new THREE.CubeCamera(0.5, 800, this.cubeRenderTarget);
    // Layer 0 = everything except the water mesh (which is on layer 1).
    // This means the cube camera sees the sky cylinder, island, trees, etc.
    this.cubeCamera.layers.set(0);
    scene.add(this.cubeCamera);

    this.environmentMap = this.cubeRenderTarget.texture;

    this.setBackgroundColor(initialColor);
  }

  /**
   * Image-based lighting for PBR materials (trees, Jake, terrain…).
   * Captured once from the sky alone and prefiltered with PMREM, so objects get
   * a soft blue sky light from above and a dark sea bounce from below.
   * (Using the live reflection cube here forced a PMREM rebuild every update.)
   */
  private buildStaticEnvironment(): void {
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(this.zenithColor);

    const sky = new THREE.Mesh(this.mesh.geometry, this.mesh.material);
    sky.rotation.y = this.mesh.rotation.y;
    envScene.add(sky);

    const sea = new THREE.Mesh(
      new THREE.CircleGeometry(1000, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x1b5568 }),
    );
    sea.position.y = -5;
    envScene.add(sea);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const target = pmrem.fromScene(envScene, 0.04, 0.5, 1200);
    pmrem.dispose();
    sea.geometry.dispose();
    (sea.material as THREE.Material).dispose();

    this.scene.environment = target.texture;
    this.scene.environmentIntensity = 0.6;
  }

  setBackgroundColor(color: string): void {
    this.scene.background = new THREE.Color(color);
    this.capMaterial.color.set(color);
  }

  get cylinderRotation(): number {
    return this.mesh.rotation.y;
  }

  set cylinderRotation(angle: number) {
    this.mesh.rotation.y = angle;
  }

  update(_delta: number, _elapsed: number): void {
    // Keep the cylinder centered on the camera so it can never be reached.
    this.mesh.position.copy(this.camera.position);

    // Mirror the main camera across the water plane (Y = 0).
    // The water shader samples reflect(viewDir, normal) in the cube map;
    // placing the cube camera at (cx, -cy, cz) makes that direction map
    // directly to the correct planar-reflection view of the scene.
    if (++this.frameIndex % REFLECTION_UPDATE_INTERVAL === 0) {
      this.cubeCamera.position.set(
        this.camera.position.x,
        -this.camera.position.y,
        this.camera.position.z,
      );
      // The 6 cube faces would otherwise each re-render the sun's shadow map.
      const shadowAutoUpdate = this.renderer.shadowMap.autoUpdate;
      this.renderer.shadowMap.autoUpdate = false;
      this.cubeCamera.update(this.renderer, this.scene);
      this.renderer.shadowMap.autoUpdate = shadowAutoUpdate;
    }
  }
}
