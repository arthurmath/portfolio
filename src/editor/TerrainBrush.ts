import * as THREE from 'three';
import type { Island } from '../world/Island';

export type BrushMode = 'raise' | 'lower' | 'smooth' | 'flatten';

/**
 * Raycasts against the island mesh, shows a circle cursor, and paints
 * height deltas on the sculpt layer.
 */
export class TerrainBrush {
  radius = 2.0;
  strength = 0.04;
  mode: BrushMode = 'raise';

  private active = false;
  private painting = false;

  private readonly camera: THREE.Camera;
  private readonly canvas: HTMLElement;
  private readonly island: Island;
  private readonly scene: THREE.Scene;

  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();

  private readonly cursor: THREE.Mesh;

  private readonly _onPointerDown: (e: PointerEvent) => void;
  private readonly _onPointerMove: (e: PointerEvent) => void;
  private readonly _onPointerUp: (e: PointerEvent) => void;

  onStroke?: () => void; // called after each brush stroke completes

  constructor(
    camera: THREE.Camera,
    canvas: HTMLElement,
    island: Island,
    scene: THREE.Scene,
  ) {
    this.camera = camera;
    this.canvas = canvas;
    this.island = island;
    this.scene = scene;

    // Flat ring that sits on the terrain surface
    const geo = new THREE.RingGeometry(0.9, 1.0, 48);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      depthTest: false,
      transparent: true,
      opacity: 0.85,
    });
    this.cursor = new THREE.Mesh(geo, mat);
    this.cursor.renderOrder = 999;
    this.cursor.visible = false;
    this.scene.add(this.cursor);

    this._onPointerDown = this.onPointerDown.bind(this);
    this._onPointerMove = this.onPointerMove.bind(this);
    this._onPointerUp = this.onPointerUp.bind(this);
  }

  setActive(active: boolean): void {
    if (this.active === active) return;
    this.active = active;

    if (active) {
      this.canvas.addEventListener('pointerdown', this._onPointerDown);
      this.canvas.addEventListener('pointermove', this._onPointerMove);
      this.canvas.addEventListener('pointerup', this._onPointerUp);
      this.canvas.addEventListener('pointerleave', this._onPointerUp);
    } else {
      this.canvas.removeEventListener('pointerdown', this._onPointerDown);
      this.canvas.removeEventListener('pointermove', this._onPointerMove);
      this.canvas.removeEventListener('pointerup', this._onPointerUp);
      this.canvas.removeEventListener('pointerleave', this._onPointerUp);
      this.painting = false;
      this.cursor.visible = false;
    }
  }

  /** Rebuild cursor ring when radius changes. */
  updateCursorRadius(): void {
    const geo = new THREE.RingGeometry(this.radius * 0.95, this.radius, 48);
    geo.rotateX(-Math.PI / 2);
    this.cursor.geometry.dispose();
    this.cursor.geometry = geo;
  }

  dispose(): void {
    this.setActive(false);
    this.cursor.geometry.dispose();
    (this.cursor.material as THREE.Material).dispose();
    this.scene.remove(this.cursor);
  }

  // ─── Private ─────────────────────────────────────────────────────────────

  private hit(clientX: number, clientY: number): THREE.Vector3 | null {
    const rect = this.canvas.getBoundingClientRect();
    this.ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObject(this.island.mesh, false);
    return hits.length > 0 ? hits[0].point : null;
  }

  private paint(point: THREE.Vector3): void {
    switch (this.mode) {
      case 'raise':
        this.island.applyBrush(point.x, point.z, this.strength, this.radius);
        break;
      case 'lower':
        this.island.applyBrush(point.x, point.z, -this.strength, this.radius);
        break;
      case 'smooth':
        this.island.applySmooth(point.x, point.z, this.radius);
        break;
      case 'flatten':
        this.island.applyFlatten(point.x, point.z, this.radius);
        break;
    }
  }

  private onPointerDown(e: PointerEvent): void {
    if (e.button !== 0) return; // left-click only
    const pt = this.hit(e.clientX, e.clientY);
    if (!pt) return;
    this.painting = true;
    this.paint(pt);
  }

  private onPointerMove(e: PointerEvent): void {
    const pt = this.hit(e.clientX, e.clientY);
    if (!pt) {
      this.cursor.visible = false;
      return;
    }

    this.cursor.position.set(pt.x, pt.y + 0.05, pt.z);
    this.cursor.visible = true;

    if (this.painting) {
      this.paint(pt);
    }
  }

  private onPointerUp(e: PointerEvent): void {
    if (e.button !== 0 && e.type !== 'pointerleave') return;
    if (this.painting) {
      this.painting = false;
      this.onStroke?.();
    }
  }
}
