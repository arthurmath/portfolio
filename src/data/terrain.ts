import type { Vec3 } from '../types';

/**
 * A 3D object placed on the terrain (not a stop/section marker).
 * This is the persistent "memory" for scene decoration objects.
 */
export interface PlacedObject {
  id: string;
  modelPath: string;
  position: Vec3;
  /** Euler Y-rotation in radians. */
  rotationY: number;
  scale: number;
  heightOffset?: number;
}

/**
 * Terrain configuration and placed objects.
 * Edit via the terrain editor at /editor.html, then save to apply changes.
 *
 * sculptDeltas: sparse map of vertex_index → height_delta.
 * Vertex indices match the PlaneGeometry with ISLAND_SEGMENTS=100 segments,
 * indexed as: iz * 101 + ix  (ix: 0→100 maps x: -20→20, same for z).
 */
export interface TerrainData {
  seed: number;
  sculptDeltas: Record<number, number>;
  objects: PlacedObject[];
}

export const terrainData: TerrainData = {
  seed: 123,
  sculptDeltas: {},
  objects: [],
};
