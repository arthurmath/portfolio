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
    
    if (!gltf.scene.userData.materialsProcessed) {
      gltf.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          // Boost materials that might appear too dark in low-poly scenes
          if (mesh.material) {
            const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            materials.forEach((m) => {
              if ('envMapIntensity' in m) {
                (m as any).envMapIntensity = 5000.0;
              }
              // Add a subtle emissive glow to brighten the model without changing scene lights
              if ('emissive' in m && 'color' in m) {
                const mat = m as any;
                mat.emissive.copy(mat.color).multiplyScalar(0.05);
              }
            });
          }
        }
      });
      gltf.scene.userData.materialsProcessed = true;
    }

    const root = gltf.scene.clone();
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
