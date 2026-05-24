export type Vec3 = [number, number, number];

export interface SectionContent {
  text: string;
  image?: string;
}

export interface Section {
  id: string;
  title: string;
  /** World position of the marker on the island. */
  position: Vec3;
  color: number;
  content: SectionContent;
  /** Optional path under /public, e.g. '/models/tree.glb'. */
  modelPath?: string | null;
  /** Optional uniform scale applied to a loaded GLB. */
  modelScale?: number;
  /** If true, the marker/model won't bob or rotate. */
  isStatic?: boolean;
  /** Fixed world position for the glass panel. */
  panelPosition?: Vec3;
  /** Fixed world rotation (Euler) for the glass panel. */
  panelRotation?: Vec3;
  /** Progress (0-1) at which the panel appears. */
  appearanceProgress?: number;
}

export interface Updatable {
  update(delta: number, elapsed: number): void;
}
