import * as THREE from 'three';
import type { Vec3 } from '../types';

export interface CameraPathPoint {
  position: Vec3;
  lookAt: Vec3;
  roll?: number;
}

export class CameraPathMover {
  private active = false;
  private selectedIndex: number | null = null;
  private selectedType: 'position' | 'lookAt' | null = null;
  
  private dragging = false;
  private downX = 0;
  private downY = 0;

  private readonly camera: THREE.Camera;
  private readonly canvas: HTMLElement;
  private readonly scene: THREE.Scene;

  private readonly points: CameraPathPoint[];

  private readonly group = new THREE.Group();
  private readonly pathLine: THREE.Line;
  private readonly pointMeshes: { pos: THREE.Mesh, lookAt: THREE.Mesh, line: THREE.Line, upLine: THREE.Line }[] = [];

  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  
  private dragPlane = new THREE.Plane();
  private dragOffset = new THREE.Vector3();

  private readonly _onPointerDown: (e: PointerEvent) => void;
  private readonly _onPointerMove: (e: PointerEvent) => void;
  private readonly _onPointerUp: (e: PointerEvent) => void;

  onSelectionChange?: (index: number | null, type: 'position' | 'lookAt' | null) => void;
  onPathChange?: () => void;

  constructor(
    camera: THREE.Camera,
    canvas: HTMLElement,
    scene: THREE.Scene,
    initialPoints: CameraPathPoint[]
  ) {
    this.camera = camera;
    this.canvas = canvas;
    this.scene = scene;
    
    // Deep copy points
    this.points = initialPoints.map(p => ({
      position: [...p.position] as Vec3,
      lookAt: [...p.lookAt] as Vec3,
      roll: p.roll ?? 0,
    }));

    // Path curve
    const mat = new THREE.LineBasicMaterial({ color: 0x00ff00, linewidth: 2, depthTest: false });
    const geo = new THREE.BufferGeometry();
    this.pathLine = new THREE.Line(geo, mat);
    this.pathLine.renderOrder = 999;
    this.group.add(this.pathLine);

    this.scene.add(this.group);

    this._onPointerDown = this.onPointerDown.bind(this);
    this._onPointerMove = this.onPointerMove.bind(this);
    this._onPointerUp = this.onPointerUp.bind(this);

    this.rebuildVisuals();
  }

  setActive(active: boolean): void {
    if (this.active === active) return;
    this.active = active;

    this.group.visible = active;

    if (active) {
      this.canvas.addEventListener('pointerdown', this._onPointerDown);
      this.canvas.addEventListener('pointermove', this._onPointerMove);
      this.canvas.addEventListener('pointerup', this._onPointerUp);
      this.rebuildVisuals();
    } else {
      this.canvas.removeEventListener('pointerdown', this._onPointerDown);
      this.canvas.removeEventListener('pointermove', this._onPointerMove);
      this.canvas.removeEventListener('pointerup', this._onPointerUp);
      this.deselect();
    }
  }

  getPoints(): CameraPathPoint[] {
    return this.points.map(p => ({
      position: [...p.position] as Vec3,
      lookAt: [...p.lookAt] as Vec3,
      roll: p.roll ?? 0,
    }));
  }

  getSelected(): { index: number, type: 'position' | 'lookAt' } | null {
    if (this.selectedIndex === null || this.selectedType === null) return null;
    return { index: this.selectedIndex, type: this.selectedType };
  }

  updateSelectedY(y: number) {
    const sel = this.getSelected();
    if (!sel) return;
    this.points[sel.index][sel.type][1] = y;
    this.rebuildVisuals();
    this.onPathChange?.();
  }

  updateSelectedRoll(roll: number) {
    const sel = this.getSelected();
    if (!sel) return;
    this.points[sel.index].roll = roll;
    this.rebuildVisuals();
    this.onPathChange?.();
  }

  addPoint(pos: Vec3, lookAt: Vec3) {
    this.points.push({ position: [...pos], lookAt: [...lookAt], roll: 0 });
    this.rebuildVisuals();
    this.onPathChange?.();
  }

  deleteSelected() {
    if (this.selectedIndex === null) return;
    this.points.splice(this.selectedIndex, 1);
    this.deselect();
    this.rebuildVisuals();
    this.onPathChange?.();
  }

  dispose(): void {
    this.setActive(false);
    this.scene.remove(this.group);
  }

  private rebuildVisuals() {
    // Clear old meshes
    for (const m of this.pointMeshes) {
      this.group.remove(m.pos);
      this.group.remove(m.lookAt);
      this.group.remove(m.line);
      this.group.remove(m.upLine);
    }
    this.pointMeshes.length = 0;

    const posGeo = new THREE.SphereGeometry(0.5);
    const lookAtGeo = new THREE.SphereGeometry(0.3);

    for (let i = 0; i < this.points.length; i++) {
      const p = this.points[i];
      
      const posMat = new THREE.MeshBasicMaterial({ 
        color: this.selectedIndex === i && this.selectedType === 'position' ? 0xffff00 : 0x00ff00,
        depthTest: false
      });
      const posMesh = new THREE.Mesh(posGeo, posMat);
      posMesh.position.set(...p.position);
      posMesh.renderOrder = 999;
      posMesh.userData = { index: i, type: 'position' };
      this.group.add(posMesh);

      const lookAtMat = new THREE.MeshBasicMaterial({ 
        color: this.selectedIndex === i && this.selectedType === 'lookAt' ? 0xffff00 : 0xff0000,
        depthTest: false
      });
      const lookAtMesh = new THREE.Mesh(lookAtGeo, lookAtMat);
      lookAtMesh.position.set(...p.lookAt);
      lookAtMesh.renderOrder = 999;
      lookAtMesh.userData = { index: i, type: 'lookAt' };
      this.group.add(lookAtMesh);

      const lineGeo = new THREE.BufferGeometry().setFromPoints([posMesh.position, lookAtMesh.position]);
      const lineMat = new THREE.LineBasicMaterial({ color: 0xaaaaaa, depthTest: false, transparent: true, opacity: 0.5 });
      const line = new THREE.Line(lineGeo, lineMat);
      line.renderOrder = 998;
      this.group.add(line);

      const dummyCam = new THREE.PerspectiveCamera();
      dummyCam.position.set(...p.position);
      dummyCam.lookAt(new THREE.Vector3(...p.lookAt));
      dummyCam.rotateZ(p.roll ?? 0);
      
      const upDir = new THREE.Vector3(0, 1, 0).applyQuaternion(dummyCam.quaternion);
      const upEnd = new THREE.Vector3(...p.position).add(upDir.multiplyScalar(2));
      const upLineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...p.position), upEnd]);
      const upLineMat = new THREE.LineBasicMaterial({ color: 0x00ffff, depthTest: false });
      const upLine = new THREE.Line(upLineGeo, upLineMat);
      upLine.renderOrder = 998;
      this.group.add(upLine);

      this.pointMeshes.push({ pos: posMesh, lookAt: lookAtMesh, line, upLine });
    }

    if (this.points.length > 1) {
      const curve = new THREE.CatmullRomCurve3(this.points.map(p => new THREE.Vector3(...p.position)));
      this.pathLine.geometry.setFromPoints(curve.getPoints(50 * this.points.length));
    } else {
      this.pathLine.geometry.setFromPoints([]);
    }
  }

  private hitPoint(clientX: number, clientY: number): { index: number, type: 'position' | 'lookAt', point: THREE.Vector3 } | null {
    const rect = this.canvas.getBoundingClientRect();
    this.ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.ndc, this.camera);
    
    const targets = this.pointMeshes.flatMap(m => [m.pos, m.lookAt]);
    const hits = this.raycaster.intersectObjects(targets, false);
    
    if (hits.length === 0) return null;
    return {
      index: hits[0].object.userData.index,
      type: hits[0].object.userData.type,
      point: hits[0].point
    };
  }

  private select(index: number, type: 'position' | 'lookAt'): void {
    this.selectedIndex = index;
    this.selectedType = type;
    this.rebuildVisuals();
    this.onSelectionChange?.(index, type);
  }

  private deselect(): void {
    this.selectedIndex = null;
    this.selectedType = null;
    this.rebuildVisuals();
    this.onSelectionChange?.(null, null);
  }

  private onPointerDown(e: PointerEvent): void {
    if (e.button !== 0) return;
    this.downX = e.clientX;
    this.downY = e.clientY;
    this.dragging = false;

    const hit = this.hitPoint(e.clientX, e.clientY);
    if (hit) {
      this.select(hit.index, hit.type);
      
      // Setup drag plane
      const p = this.points[hit.index][hit.type];
      const objPos = new THREE.Vector3(...p);
      const normal = new THREE.Vector3(0, 1, 0); // drag on XZ plane
      this.dragPlane.setFromNormalAndCoplanarPoint(normal, objPos);
      
      this.raycaster.setFromCamera(this.ndc, this.camera);
      const intersect = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.dragPlane, intersect)) {
        this.dragOffset.copy(intersect).sub(objPos);
      }
    }
  }

  private onPointerMove(e: PointerEvent): void {
    if (this.selectedIndex === null || this.selectedType === null || e.buttons !== 1) return;
    const dx = Math.abs(e.clientX - this.downX) + Math.abs(e.clientY - this.downY);
    if (dx > 4) this.dragging = true;
    if (!this.dragging) return;

    const rect = this.canvas.getBoundingClientRect();
    this.ndc.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.ndc, this.camera);
    
    const intersect = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.dragPlane, intersect)) {
      const newPos = intersect.sub(this.dragOffset);
      this.points[this.selectedIndex][this.selectedType][0] = newPos.x;
      this.points[this.selectedIndex][this.selectedType][2] = newPos.z;
      this.rebuildVisuals();
      this.onPathChange?.();
    }
  }

  private onPointerUp(e: PointerEvent): void {
    if (e.button !== 0) return;
    if (!this.dragging) {
      const hit = this.hitPoint(e.clientX, e.clientY);
      if (!hit) this.deselect();
    }
    this.dragging = false;
  }
}
