import * as THREE from 'three';
import type { AssetLoader } from '../utils/AssetLoader';
import type { PlacedObject } from '../data/terrain';

export class WorldObjects {
  readonly group = new THREE.Group();

  constructor(objects: PlacedObject[], assets: AssetLoader) {
    this.group.name = 'WorldObjects';
    
    for (const obj of objects) {
      this.loadAndAdd(obj, assets).catch(err => {
        console.warn(`[WorldObjects] Failed to load ${obj.modelPath}:`, err);
      });
    }
  }

  private async loadAndAdd(obj: PlacedObject, assets: AssetLoader): Promise<void> {
    const root = await assets.loadModel(obj.modelPath);
    root.position.set(...obj.position);
    root.rotation.y = obj.rotationY;
    root.scale.setScalar(obj.scale);
    this.group.add(root);
  }
}
