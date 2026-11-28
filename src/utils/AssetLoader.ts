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
   * Artists' colors carry over; materials are only made physically plausible
   * (non-metallic foliage, alpha-tested leaves) and set to cast/receive shadows.
   */
  async loadModel(path: string): Promise<THREE.Object3D> {
    const gltf = await this.loadGLTF(path);
    
    if (!gltf.scene.userData.materialsProcessed) {
      gltf.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          if (mesh.material) {
            const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            materials.forEach((m) => {
              if (m instanceof THREE.MeshStandardMaterial) {
                // Exported foliage/bark comes with metalness 0.4, which makes
                // leaves and trunks look like painted metal. Nature is dielectric.
                m.metalness = 0;
                m.roughness = Math.max(m.roughness, 0.85);
                m.envMapIntensity = 1;
              }
              // Leaves are exported as BLEND: alpha-test instead so they sort
              // correctly and cast shadows with the right silhouette.
              if (m.transparent) {
                m.transparent = false;
                m.alphaTest = 0.5;
                m.depthWrite = true;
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
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });

    return root;
  }
}
