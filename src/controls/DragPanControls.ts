import * as THREE from 'three';
import type { Updatable } from '../types';

export interface DragPanOptions {
  pivot?: THREE.Vector3;
  panLimit?: number;
  minDistance?: number;
  maxDistance?: number;
  dampingPan?: number;
  dampingZoom?: number;
  dampingRotate?: number;
  zoomSpeed?: number;
  moveSpeed?: number;
  rotateSpeed?: number;
  /** Which mouse button triggers rotation. 0 = left (default), 2 = right. */
  rotateButton?: 0 | 2;
}

/**
 * Camera controls with a fixed orientation.
 *
 *  - drag pans the camera in the world XZ plane (using the camera's right
 *    axis and its forward projected onto XZ, so panning feels correct under
 *    the locked 3/4 angle)
 *  - scroll zooms the camera along its constant view direction
 *  - quaternion is computed once at init and never modified afterwards
 *
 * Position model:   camera.position = pivot + viewDir * distance
 *   where pivot.xz is panned, distance is zoomed, and viewDir is constant.
 */
export class DragPanControls implements Updatable {
  enabled = true;

  private readonly camera: THREE.PerspectiveCamera;
  private readonly domElement: HTMLElement;
  private readonly viewDir: THREE.Vector3;
  private readonly initialDistance: number;

  private readonly pivot: THREE.Vector3;
  private readonly pivotTarget: THREE.Vector3;
  private distance: number;
  private distanceTarget: number;

  private theta: number;
  private phi: number;
  private thetaTarget: number;
  private phiTarget: number;

  private readonly panLimit: number;
  private readonly minDistance: number;
  private readonly maxDistance: number;
  private readonly dampingPan: number;
  private readonly dampingZoom: number;
  private readonly dampingRotate: number;
  private readonly zoomSpeed: number;
  private readonly moveSpeed: number;
  private readonly rotateSpeed: number;
  rotateButton: 0 | 2;

  private isDragging = false;
  private pointerId: number | null = null;
  private lastClientX = 0;
  private lastClientY = 0;

  private readonly keys: Record<string, boolean> = {};

  private readonly _right = new THREE.Vector3();
  private readonly _forward = new THREE.Vector3();

  constructor(
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    options: DragPanOptions = {},
  ) {
    this.camera = camera;
    this.domElement = domElement;

    const pivot = options.pivot ?? new THREE.Vector3(0, 0, 0);
    this.pivot = pivot.clone();
    this.pivotTarget = pivot.clone();

    const offset = new THREE.Vector3().subVectors(camera.position, pivot);
    this.initialDistance = offset.length();
    this.viewDir = offset.clone().normalize();
    this.distance = this.initialDistance;
    this.distanceTarget = this.initialDistance;

    // Initialize rotation from camera position
    this.theta = Math.atan2(this.viewDir.x, this.viewDir.z);
    this.phi = Math.acos(THREE.MathUtils.clamp(this.viewDir.y, -1, 1));
    this.thetaTarget = this.theta;
    this.phiTarget = this.phi;

    this.panLimit = options.panLimit ?? 8;
    this.minDistance = options.minDistance ?? Math.max(2, this.initialDistance * 0.1);
    this.maxDistance = options.maxDistance ?? this.initialDistance * 1.8;
    this.dampingPan = options.dampingPan ?? 0.18;
    this.dampingZoom = options.dampingZoom ?? 0.2;
    this.dampingRotate = options.dampingRotate ?? 0.15;
    this.zoomSpeed = options.zoomSpeed ?? 0.0015;
    this.moveSpeed = options.moveSpeed ?? 0.2;
    this.rotateSpeed = options.rotateSpeed ?? 0.005;
    this.rotateButton = options.rotateButton ?? 0;

    camera.lookAt(pivot);
    camera.updateMatrixWorld();

    this.attach();
  }

  private attach(): void {
    this.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.domElement.addEventListener('pointermove', this.onPointerMove);
    this.domElement.addEventListener('pointerup', this.onPointerUp);
    this.domElement.addEventListener('pointercancel', this.onPointerUp);
    this.domElement.addEventListener('wheel', this.onWheel, { passive: false });
    if (this.rotateButton === 2) {
      this.domElement.addEventListener('contextmenu', this.onContextMenu);
    }
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  dispose(): void {
    this.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.domElement.removeEventListener('pointermove', this.onPointerMove);
    this.domElement.removeEventListener('pointerup', this.onPointerUp);
    this.domElement.removeEventListener('pointercancel', this.onPointerUp);
    this.domElement.removeEventListener('wheel', this.onWheel);
    this.domElement.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
  }

  private readonly onContextMenu = (e: Event): void => {
    e.preventDefault();
  };

  /**
   * Re-derive pivot/distance state from the current camera.position so that,
   * after an external camera animation (e.g. a GSAP fly-in), resuming user
   * input is seamless.
   */
  syncFromCamera(): void {
    const offset = new THREE.Vector3().subVectors(this.camera.position, this.pivot);
    this.distanceTarget = THREE.MathUtils.clamp(
      offset.length(),
      this.minDistance,
      this.maxDistance,
    );
    this.distance = this.distanceTarget;

    this.viewDir.copy(offset).normalize();
    this.thetaTarget = Math.atan2(this.viewDir.x, this.viewDir.z);
    this.phiTarget = Math.acos(THREE.MathUtils.clamp(this.viewDir.y, -1, 1));
    this.theta = this.thetaTarget;
    this.phi = this.phiTarget;

    const newPivot = new THREE.Vector3()
      .copy(this.camera.position)
      .addScaledVector(this.viewDir, -this.distance);
    newPivot.x = THREE.MathUtils.clamp(newPivot.x, -this.panLimit, this.panLimit);
    newPivot.z = THREE.MathUtils.clamp(newPivot.z, -this.panLimit, this.panLimit);
    this.pivot.copy(newPivot);
    this.pivotTarget.copy(newPivot);
    this.applyPosition();
  }

  update(delta: number, _elapsed: number): void {
    // Keyboard movement
    if (this.enabled) {
      const right = this.getCameraRightOnXZ(this._right);
      const forward = this.getCameraForwardOnXZ(this._forward);

      // moveSpeed is now units per second
      const speed = this.moveSpeed * delta * 60; // normalized to 60fps for now, or just use delta directly

      if (this.keys['KeyW'] || this.keys['KeyZ']) this.pivotTarget.addScaledVector(forward, speed);
      if (this.keys['KeyS']) this.pivotTarget.addScaledVector(forward, -speed);
      if (this.keys['KeyA'] || this.keys['KeyQ']) this.pivotTarget.addScaledVector(right, -speed);
      if (this.keys['KeyD']) this.pivotTarget.addScaledVector(right, speed);

      this.pivotTarget.x = THREE.MathUtils.clamp(this.pivotTarget.x, -this.panLimit, this.panLimit);
      this.pivotTarget.z = THREE.MathUtils.clamp(this.pivotTarget.z, -this.panLimit, this.panLimit);
    }

    this.pivot.lerp(this.pivotTarget, this.dampingPan);
    this.distance += (this.distanceTarget - this.distance) * this.dampingZoom;

    this.theta += (this.thetaTarget - this.theta) * this.dampingRotate;
    this.phi += (this.phiTarget - this.phi) * this.dampingRotate;

    this.viewDir.set(
      Math.sin(this.theta) * Math.sin(this.phi),
      Math.cos(this.phi),
      Math.cos(this.theta) * Math.sin(this.phi),
    );

    this.applyPosition();
  }

  private readonly applyPosition = (): void => {
    this.camera.position
      .copy(this.pivot)
      .addScaledVector(this.viewDir, this.distance);
    this.camera.lookAt(this.pivot);
  };

  private getCameraRightOnXZ(out: THREE.Vector3): THREE.Vector3 {
    out.setFromMatrixColumn(this.camera.matrixWorld, 0);
    out.y = 0;
    if (out.lengthSq() < 1e-6) out.set(1, 0, 0);
    return out.normalize();
  }

  private getCameraForwardOnXZ(out: THREE.Vector3): THREE.Vector3 {
    out.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    out.y = 0;
    if (out.lengthSq() < 1e-6) out.set(0, 0, -1);
    return out.normalize();
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (!this.enabled) return;
    if (e.pointerType === 'mouse' && e.button !== this.rotateButton) return;
    this.isDragging = true;
    this.pointerId = e.pointerId;
    this.lastClientX = e.clientX;
    this.lastClientY = e.clientY;
    this.domElement.setPointerCapture(e.pointerId);
    this.domElement.classList.add('dragging');
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (!this.enabled || !this.isDragging || e.pointerId !== this.pointerId) return;
    const dx = e.clientX - this.lastClientX;
    const dy = e.clientY - this.lastClientY;
    this.lastClientX = e.clientX;
    this.lastClientY = e.clientY;

    this.thetaTarget -= dx * this.rotateSpeed;
    this.phiTarget = THREE.MathUtils.clamp(
      this.phiTarget - dy * this.rotateSpeed,
      // 0.1,
      // Math.PI / 2 - 0.1,
      0.01,
      Math.PI - 0.01,
    );
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    this.keys[e.code] = true;
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keys[e.code] = false;
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointerId) return;
    this.isDragging = false;
    this.pointerId = null;
    if (this.domElement.hasPointerCapture(e.pointerId)) {
      this.domElement.releasePointerCapture(e.pointerId);
    }
    this.domElement.classList.remove('dragging');
  };

  private readonly onWheel = (e: WheelEvent): void => {
    if (!this.enabled) return;
    e.preventDefault();
    const factor = 1 + e.deltaY * this.zoomSpeed;
    this.distanceTarget = THREE.MathUtils.clamp(
      this.distanceTarget * factor,
      this.minDistance,
      this.maxDistance,
    );
  };
}
