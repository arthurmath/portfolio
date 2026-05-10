import * as THREE from 'three';
import type { Updatable } from '../types';

export class Sky implements Updatable {
  readonly mesh: THREE.Mesh;
  readonly texture: THREE.Texture;
  readonly environmentMap: THREE.CubeTexture;

  constructor(private camera: THREE.Camera, private scene: THREE.Scene, initialColor: string = '#ffffff') {
    // 1. Load the texture for the cylinder mesh
    const textureLoader = new THREE.TextureLoader();
    this.texture = textureLoader.load('/images/sky_square.png');
    this.texture.colorSpace = THREE.SRGBColorSpace;

    // 2. Create the cylinder mesh
    // Radius top: 400, Radius bottom: 400, Height: 600, Radial segments: 64, Height segments: 1, Open ended: true
    const geo = new THREE.CylinderGeometry(400, 400, 600, 64, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      map: this.texture,
      side: THREE.BackSide,
      fog: false,
    });

    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.name = 'SkyCylinder';
    // We'll let App.ts add this to the scene, or we can do it here. 
    // To match the user's previous setup, we'll do some setup here.

    // 3. Create the environment map for reflections (keep as CubeTexture for Water.ts compatibility)
    // We use the same image for all faces. While this has seams, it's only for reflections.
    const cubeTextureLoader = new THREE.CubeTextureLoader();
    const path = '/images/gradient_image.png';
    this.environmentMap = cubeTextureLoader.load([
      path, path, path, path, path, path
    ]);

    // Set a solid background color to fill the top/bottom of the cylinder
    this.setBackgroundColor(initialColor);
    scene.environment = this.environmentMap;
  }

  setBackgroundColor(color: string): void {
    this.scene.background = new THREE.Color(color);
  }

  update(_delta: number, _elapsed: number): void {
    // Keep the cylinder centered on the camera so the user can never reach it
    this.mesh.position.copy(this.camera.position);
  }
}
