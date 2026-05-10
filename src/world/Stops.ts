import * as THREE from 'three';
import type { AssetLoader } from '../utils/AssetLoader';
import type { Section, Updatable } from '../types';

import type { Island } from './Island';


/**
 * Builds a clickable marker per section, anchored on the island.
 *
 * Each marker is a low-poly diamond (octahedron) with the section color.
 * If the section has a `modelPath`, the placeholder is replaced by the
 * loaded GLB asynchronously; the parent group still serves as the click
 * target so the section id always resolves.
 */
export class Stops implements Updatable {
  readonly group: THREE.Group;
  readonly pickables: THREE.Object3D[] = [];

  private readonly animatedParts: THREE.Group[] = [];
  private readonly basePositions: THREE.Vector3[] = [];
  /** Mutable reference so moveStop() can update position data. */
  private readonly _sections: Section[];

  constructor(sections: Section[], assets: AssetLoader, island: Island) {
    this._sections = sections;
    this.group = new THREE.Group();
    this.group.name = 'Stops';

    for (const section of sections) {
      const anchor = new THREE.Group();
      anchor.name = `Stop:${section.id}`;

      const elevation = island.getElevationAt(section.position[0], section.position[2]);
      anchor.position.set(section.position[0], elevation + 0.2, section.position[2]);

      anchor.userData.sectionId = section.id;

      // The moving part will contain the gem or the loaded model
      const movingPart = new THREE.Group();
      movingPart.name = 'MovingPart';
      movingPart.userData.isStatic = !!section.isStatic;
      anchor.add(movingPart);

      const marker = Stops.makeGem(section.color);
      marker.userData.sectionId = section.id;
      movingPart.add(marker);

      // The base is static and added directly to the anchor, but only for octahedrons (no modelPath)
      if (!section.modelPath) {
        const base = Stops.makeBase();
        anchor.add(base);
      }

      this.group.add(anchor);
      this.animatedParts.push(movingPart);
      this.basePositions.push(movingPart.position.clone());
      this.pickables.push(anchor);

      if (section.modelPath) {
        this.loadModel(movingPart, marker, section, assets).catch((err) => {
          console.warn(`[Stops] Failed to load ${section.modelPath} for "${section.id}":`, err);
        });
      }
    }
  }

  private async loadModel(
    parent: THREE.Group,
    placeholder: THREE.Object3D,
    section: Section,
    assets: AssetLoader,
  ): Promise<void> {
    if (!section.modelPath) return;
    const model = await assets.loadModel(section.modelPath);
    if (section.modelScale && section.modelScale > 0) {
      model.scale.setScalar(section.modelScale);
    }
    model.userData.sectionId = section.id;
    model.traverse((child) => {
      child.userData.sectionId = section.id;
    });
    parent.remove(placeholder);
    placeholder.traverse((c) => {
      const mesh = c as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry.dispose();
        const m = mesh.material as THREE.Material | THREE.Material[];
        if (Array.isArray(m)) m.forEach((x) => x.dispose());
        else m.dispose();
      }
    });
    parent.add(model);
  }

  private static makeGem(color: number): THREE.Mesh {
    const gemGeo = new THREE.OctahedronGeometry(0.55, 0);
    const gemMat = new THREE.MeshLambertMaterial({
      color,
      flatShading: true,
      emissive: color,
      emissiveIntensity: 0.2,
    });
    const gem = new THREE.Mesh(gemGeo, gemMat);
    gem.position.y = 1.2;
    gem.scale.set(1.1, 1.4, 1.1);
    return gem;
  }

  private static makeBase(): THREE.Mesh {
    const baseGeo = new THREE.CylinderGeometry(0.35, 0.45, 0.25, 8);
    const baseMat = new THREE.MeshLambertMaterial({ color: 0xf2efe5, flatShading: true });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = 0.12;
    const a = 1.5;
    base.scale.set(a, a, a);
    return base;
  }

  /**
   * Re-snap every stop anchor to the current island elevation.
   * Call this after terrain sculpting to keep markers on the surface.
   */
  updateElevations(island: Island): void {
    for (const anchor of this.group.children) {
      const id = anchor.userData.sectionId as string | undefined;
      if (!id) continue;
      const sec = this._sections.find((s) => s.id === id);
      if (!sec) continue;
      const elev = island.getElevationAt(sec.position[0], sec.position[2]);
      anchor.position.y = elev + 0.2;
    }
  }

  /**
   * Move a specific stop anchor to a new XZ position, snapping Y to the island.
   */
  moveStop(id: string, x: number, z: number, island: Island): void {
    const anchor = this.group.children.find((c) => c.userData.sectionId === id);
    if (!anchor) return;
    const sec = this._sections.find((s) => s.id === id);
    if (!sec) return;
    sec.position[0] = x;
    sec.position[2] = z;
    const elev = island.getElevationAt(x, z);
    anchor.position.set(x, elev + 0.2, z);
  }

  update(_delta: number, elapsed: number): void {
    for (let i = 0; i < this.animatedParts.length; i++) {
      const part = this.animatedParts[i];
      if (part.userData.isStatic) continue;

      const basePos = this.basePositions[i];
      const phase = i * 0.7;
      part.position.y = basePos.y + Math.sin(elapsed * 1.5 + phase) * 0.08;
      part.rotation.y += 0.6 * (1 / 60);
    }
  }
}
