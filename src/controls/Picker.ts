import * as THREE from 'three';

const CLICK_PIXEL_THRESHOLD = 6;

export type ClickHandler = (id: string, object: THREE.Object3D) => void;

/**
 * Raycaster-based click picker that distinguishes click from drag using a
 * small pixel-movement threshold between pointerdown and pointerup.
 *
 * Stop meshes are tagged via `userData.sectionId`; only those are tested.
 */
export class Picker {
  private readonly camera: THREE.Camera;
  private readonly domElement: HTMLElement;
  private readonly targets: THREE.Object3D[] = [];

  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();

  private downX = 0;
  private downY = 0;
  private downPointerId: number | null = null;
  private moved = false;

  onClick: ClickHandler | null = null;

  constructor(camera: THREE.Camera, domElement: HTMLElement) {
    this.camera = camera;
    this.domElement = domElement;
    this.attach();
  }

  setTargets(objects: THREE.Object3D[]): void {
    this.targets.length = 0;
    this.targets.push(...objects);
  }

  private attach(): void {
    this.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.domElement.addEventListener('pointermove', this.onPointerMove);
    this.domElement.addEventListener('pointerup', this.onPointerUp);
    this.domElement.addEventListener('pointercancel', this.onPointerCancel);
  }

  dispose(): void {
    this.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.domElement.removeEventListener('pointermove', this.onPointerMove);
    this.domElement.removeEventListener('pointerup', this.onPointerUp);
    this.domElement.removeEventListener('pointercancel', this.onPointerCancel);
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    this.downPointerId = e.pointerId;
    this.downX = e.clientX;
    this.downY = e.clientY;
    this.moved = false;
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (this.downPointerId !== e.pointerId) return;
    const dx = e.clientX - this.downX;
    const dy = e.clientY - this.downY;
    if (dx * dx + dy * dy > CLICK_PIXEL_THRESHOLD * CLICK_PIXEL_THRESHOLD) {
      this.moved = true;
    }
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (this.downPointerId !== e.pointerId) {
      this.downPointerId = null;
      return;
    }
    const wasClick = !this.moved;
    this.downPointerId = null;
    if (!wasClick) return;

    this.handleClick(e.clientX, e.clientY);
  };

  private readonly onPointerCancel = (e: PointerEvent): void => {
    if (this.downPointerId === e.pointerId) {
      this.downPointerId = null;
      this.moved = false;
    }
  };

  private handleClick(clientX: number, clientY: number): void {
    if (!this.onClick || this.targets.length === 0) return;
    const rect = this.domElement.getBoundingClientRect();
    this.ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.targets, true);
    if (hits.length === 0) return;

    const hit = hits[0].object;
    let cursor: THREE.Object3D | null = hit;
    while (cursor) {
      const id = cursor.userData?.sectionId as string | undefined;
      if (id) {
        this.onClick(id, cursor);
        return;
      }
      cursor = cursor.parent;
    }
  }
}
