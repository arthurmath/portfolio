import * as THREE from 'three';
import type { Island } from '../world/Island';
import type { Stops } from '../world/Stops';
import type { Section } from '../types';

/**
 * Lets the user drag stop anchors to new positions on the terrain.
 * Click a stop → select it (shows highlight), drag → move it.
 */
export class StopMover {
  private active = false;
  private selected: string | null = null; // sectionId
  private dragging = false;
  private downX = 0;
  private downY = 0;

  private readonly camera: THREE.Camera;
  private readonly canvas: HTMLElement;
  private readonly island: Island;
  private readonly scene: THREE.Scene;
  private readonly stopsObj: Stops;

  /** Mutable working copy of stop positions. */
  private readonly sections: Section[];

  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();

  /** Yellow ring shown around the selected stop. */
  private readonly selectionRing: THREE.Mesh;

  private readonly _onPointerDown: (e: PointerEvent) => void;
  private readonly _onPointerMove: (e: PointerEvent) => void;
  private readonly _onPointerUp: (e: PointerEvent) => void;

  onSelectionChange?: (id: string | null) => void;

  constructor(
    camera: THREE.Camera,
    canvas: HTMLElement,
    island: Island,
    scene: THREE.Scene,
    stopsObj: Stops,
    sections: Section[],
  ) {
    this.camera = camera;
    this.canvas = canvas;
    this.island = island;
    this.scene = scene;
    this.stopsObj = stopsObj;
    this.sections = sections.map((s) => ({ ...s, position: [...s.position] as [number, number, number] }));

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 0.85, 32),
      new THREE.MeshBasicMaterial({ color: 0xffdd00, side: THREE.DoubleSide, depthTest: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.renderOrder = 999;
    ring.visible = false;
    this.selectionRing = ring;
    this.scene.add(ring);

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
    } else {
      this.canvas.removeEventListener('pointerdown', this._onPointerDown);
      this.canvas.removeEventListener('pointermove', this._onPointerMove);
      this.canvas.removeEventListener('pointerup', this._onPointerUp);
      this.deselect();
    }
  }

  getStops(): Section[] {
    return this.sections.map((s) => ({ ...s, position: [...s.position] as [number, number, number] }));
  }

  dispose(): void {
    this.setActive(false);
    this.selectionRing.geometry.dispose();
    (this.selectionRing.material as THREE.Material).dispose();
    this.scene.remove(this.selectionRing);
  }

  // ─── Private ─────────────────────────────────────────────────────────────

  private hitTerrain(clientX: number, clientY: number): THREE.Vector3 | null {
    const rect = this.canvas.getBoundingClientRect();
    this.ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObject(this.island.mesh, false);
    return hits.length > 0 ? hits[0].point : null;
  }

  private hitStop(clientX: number, clientY: number): string | null {
    const rect = this.canvas.getBoundingClientRect();
    this.ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const targets = this.stopsObj.pickables;
    const hits = this.raycaster.intersectObjects(targets, true);
    if (hits.length === 0) return null;

    let cur: THREE.Object3D | null = hits[0].object;
    while (cur) {
      const id = cur.userData?.sectionId as string | undefined;
      if (id) return id;
      cur = cur.parent;
    }
    return null;
  }

  private select(id: string): void {
    this.selected = id;
    this.updateRingPosition(id);
    this.selectionRing.visible = true;
    this.onSelectionChange?.(id);
  }

  private deselect(): void {
    this.selected = null;
    this.selectionRing.visible = false;
    this.onSelectionChange?.(null);
  }

  private updateRingPosition(id: string): void {
    const anchor = this.stopsObj.group.children.find((c) => c.userData.sectionId === id);
    if (anchor) {
      this.selectionRing.position.set(
        anchor.position.x,
        anchor.position.y + 0.05,
        anchor.position.z,
      );
    }
  }

  private onPointerDown(e: PointerEvent): void {
    if (e.button !== 0) return;
    this.downX = e.clientX;
    this.downY = e.clientY;
    this.dragging = false;

    const id = this.hitStop(e.clientX, e.clientY);
    if (id) {
      this.select(id);
    }
  }

  private onPointerMove(e: PointerEvent): void {
    if (!this.selected || e.buttons !== 1) return;
    const dx = Math.abs(e.clientX - this.downX) + Math.abs(e.clientY - this.downY);
    if (dx > 4) this.dragging = true;
    if (!this.dragging) return;

    const pt = this.hitTerrain(e.clientX, e.clientY);
    if (!pt) return;

    this.stopsObj.moveStop(this.selected, pt.x, pt.z, this.island);

    // Update local sections copy
    const sec = this.sections.find((s) => s.id === this.selected);
    if (sec) {
      sec.position[0] = pt.x;
      sec.position[2] = pt.z;
    }

    this.updateRingPosition(this.selected);
  }

  private onPointerUp(e: PointerEvent): void {
    if (e.button !== 0) return;
    if (!this.dragging) {
      const id = this.hitStop(e.clientX, e.clientY);
      if (!id) this.deselect();
    }
    this.dragging = false;
  }
}
