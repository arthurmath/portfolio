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

  // private readonly topDisc: THREE.Mesh;
  private readonly cubeRenderTarget: THREE.WebGLCubeRenderTarget;
  private readonly cubeCamera: THREE.CubeCamera;
  private frameIndex = 0;

  constructor(
    private camera: THREE.Camera,
    private scene: THREE.Scene,
    private renderer: THREE.WebGLRenderer,
    initialColor: string = '#ffffff',
    // topRotation: number = 0,
    cylinderRotation: number = 180,
  ) {
    // 1. Load the texture for the cylinder mesh
    const textureLoader = new THREE.TextureLoader();
    this.texture = textureLoader.load('/images/sky_square.png');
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

    // // Create top and bottom discs with the same sky texture
    // const discGeo = new THREE.CircleGeometry(400, 64);
    // const discMat = new THREE.MeshBasicMaterial({
    //   map: this.texture,
    //   side: THREE.DoubleSide,
    //   fog: false,
    // });

    // this.topDisc = new THREE.Mesh(discGeo, discMat);
    // this.topDisc.position.y = 300;
    // this.topDisc.rotation.x = Math.PI / 2;
    // this.topDisc.rotation.z = topRotation;
    // this.mesh.add(this.topDisc);

    // const bottomDisc = new THREE.Mesh(discGeo, discMat);
    // bottomDisc.position.y = -300;
    // bottomDisc.rotation.x = Math.PI / 2;
    // this.mesh.add(bottomDisc);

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
    scene.environment = this.environmentMap;
  }

  setBackgroundColor(color: string): void {
    this.scene.background = new THREE.Color(color);
  }

  // get topRotation(): number {
  //   return this.topDisc.rotation.z;
  // }

  // set topRotation(angle: number) {
  //   this.topDisc.rotation.z = angle;
  // }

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
      this.cubeCamera.update(this.renderer, this.scene);
    }
  }
}
