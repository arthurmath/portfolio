import * as THREE from 'three';
import type { Updatable } from '../types';

export class Sky implements Updatable {
  // readonly mesh: THREE.Mesh;
  // readonly texture: THREE.Texture;
  readonly environmentMap: THREE.CubeTexture;

  constructor(_camera: THREE.Camera, scene: THREE.Scene) {

    // --- Skydome approach (commented out in favour of cube environment map) ---
    // this.texture = new THREE.TextureLoader().load('/images/sky.png');
    // this.texture.colorSpace = THREE.SRGBColorSpace;
    //
    // const geo = new THREE.SphereGeometry(400, 32, 16);
    //
    // // Non-linear vertical UV remap: v' = v + v² × 1.4
    // // This maps the equator (v=0.5) to texture v≈0.85 (horizon gradient)
    // // while keeping clouds visible at moderate angles above the horizon.
    // const uvs = geo.attributes.uv;
    // for (let i = 0; i < uvs.count; i++) {
    //   const v = uvs.getY(i);
    //   uvs.setY(i, Math.min(v + v * v * 1.4, 1.0));
    // }
    // uvs.needsUpdate = true;
    //
    // const mat = new THREE.MeshBasicMaterial({
    //   map: this.texture,
    //   side: THREE.BackSide,
    //   fog: false,
    // });
    //
    // this.mesh = new THREE.Mesh(geo, mat);
    // this.mesh.name = 'Skydome';

    // Environment map — same image tiled on all 6 faces of the cube
    const cubeTextureLoader = new THREE.CubeTextureLoader();
    this.environmentMap = cubeTextureLoader.load([
      '/images/sky_square.png', // positive x
      '/images/sky_square.png', // negative x
      '/images/sky_square.png', // positive y
      '/images/sky_square.png', // negative y
      '/images/sky_square.png', // positive z
      '/images/sky_square.png', // negative z
    ]);

    scene.background = this.environmentMap;
    scene.environment = this.environmentMap;
  }

  update(_delta: number, _elapsed: number): void {
    // this.mesh.position.copy(this.camera.position);
  }
}

