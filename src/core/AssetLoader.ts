import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';

/**
 * Thin GLTFLoader wrapper with caching.
 * Drop GLB files in /public/models/ and reference them by absolute path
 * (e.g. '/models/tree.glb') from data/sections.ts.
 */
export class AssetLoader {
  private readonly gltfLoader = new GLTFLoader();
  private readonly cache = new Map<string, Promise<GLTF>>();

  loadGLTF(path: string): Promise<GLTF> {
    const cached = this.cache.get(path);
    if (cached) return cached;

    const promise = new Promise<GLTF>((resolve, reject) => {
      this.gltfLoader.load(
        path,
        (gltf) => resolve(gltf),
        undefined,
        (err) => reject(err),
      );
    });
    this.cache.set(path, promise);
    return promise;
  }

  /**
   * Loads a GLB and returns its scene root, ready to be added to the world.
   * Materials are left as-is so artists' colors carry over.
   */
  async loadModel(path: string): Promise<THREE.Object3D> {
    const gltf = await this.loadGLTF(path);
    const root = gltf.scene;
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
      }
    });
    return root;
  }
}
