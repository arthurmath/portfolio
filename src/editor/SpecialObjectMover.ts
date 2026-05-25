import * as THREE from 'three';
import type { Island } from '../world/Island';
import type { Jake } from '../world/Jake';
import type { Icosaedre } from '../world/Icosahedron';
import type { Qubit } from '../world/Qubit';

export type SpecialObjectType = 'jake' | 'icosahedron' | 'qubit';

export class SpecialObjectMover {
  private active = false;
  private selected: SpecialObjectType | null = null;
  private dragging = false;
  private downX = 0;
  private downY = 0;

  private readonly camera: THREE.Camera;
  private readonly canvas: HTMLElement;
  private readonly island: Island;
  private readonly scene: THREE.Scene;
  private readonly jake: Jake;
  private readonly icosahedron: Icosaedre;
  private readonly qubit: Qubit;

  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();

  private readonly selectionBox: THREE.BoxHelper;

  readonly heightOffsets: Record<SpecialObjectType, number> = {
    jake: 0,
    icosahedron: 1,
    qubit: 1,
  };

  private readonly _onPointerDown: (e: PointerEvent) => void;
  private readonly _onPointerMove: (e: PointerEvent) => void;
  private readonly _onPointerUp: (e: PointerEvent) => void;

  onSelectionChange?: (type: SpecialObjectType | null) => void;

  constructor(
    camera: THREE.Camera,
    canvas: HTMLElement,
    island: Island,
    scene: THREE.Scene,
    jake: Jake,
    icosahedron: Icosaedre,
    qubit: Qubit,
  ) {
    this.camera = camera;
    this.canvas = canvas;
    this.island = island;
    this.scene = scene;
    this.jake = jake;
    this.icosahedron = icosahedron;
    this.qubit = qubit;

    this.selectionBox = new THREE.BoxHelper(new THREE.Mesh(), 0xffff00);
    this.selectionBox.visible = false;
    this.scene.add(this.selectionBox);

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

  setSelectedRotation(rotY: number): void {
    if (!this.selected) return;
    const obj = this.selected === 'jake' ? this.jake : this.selected === 'icosahedron' ? this.icosahedron : this.qubit;
    obj.group.rotation.y = rotY;
    this.selectionBox.update();
  }

  getSelectedRotation(): number {
    if (!this.selected) return 0;
    const obj = this.selected === 'jake' ? this.jake : this.selected === 'icosahedron' ? this.icosahedron : this.qubit;
    return obj.group.rotation.y;
  }

  setSelectedScale(scale: number): void {
    if (!this.selected) return;
    const obj = this.selected === 'jake' ? this.jake : this.selected === 'icosahedron' ? this.icosahedron : this.qubit;
    obj.group.scale.setScalar(scale);
    this.selectionBox.update();
  }

  getSelectedScale(): number {
    if (!this.selected) return 1;
    const obj = this.selected === 'jake' ? this.jake : this.selected === 'icosahedron' ? this.icosahedron : this.qubit;
    return obj.group.scale.x;
  }

  setHeightOffset(type: SpecialObjectType, offset: number): void {
    this.heightOffsets[type] = offset;
    const group = type === 'jake' ? this.jake.group : type === 'icosahedron' ? this.icosahedron.group : this.qubit.group;
    const terrainY = this.island.getElevationAt(group.position.x, group.position.z);
    group.position.y = terrainY + offset;
    if (this.selected === type) this.selectionBox.update();
  }

  setSelectedHeightOffset(offset: number): void {
    if (!this.selected) return;
    this.setHeightOffset(this.selected, offset);
  }

  getSelectedHeightOffset(): number {
    if (!this.selected) return 0;
    return this.heightOffsets[this.selected];
  }

  dispose(): void {
    this.setActive(false);
    this.selectionBox.geometry.dispose();
    (this.selectionBox.material as THREE.Material).dispose();
    this.scene.remove(this.selectionBox);
  }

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

  private hitSpecialObject(clientX: number, clientY: number): SpecialObjectType | null {
    const rect = this.canvas.getBoundingClientRect();
    this.ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.ndc, this.camera);
    
    const jakeHits = this.raycaster.intersectObject(this.jake.group, true);
    if (jakeHits.length > 0) return 'jake';
    
    const icosahedronHits = this.raycaster.intersectObject(this.icosahedron.group, true);
    if (icosahedronHits.length > 0) return 'icosahedron';

    const qubitHits = this.raycaster.intersectObject(this.qubit.group, true);
    if (qubitHits.length > 0) return 'qubit';
    
    return null;
  }

  private select(type: SpecialObjectType): void {
    this.selected = type;
    const obj = type === 'jake' ? this.jake : type === 'icosahedron' ? this.icosahedron : this.qubit;
    this.selectionBox.setFromObject(obj.group);
    this.selectionBox.visible = true;
    this.onSelectionChange?.(type);
  }

  private deselect(): void {
    this.selected = null;
    this.selectionBox.visible = false;
    this.onSelectionChange?.(null);
  }

  private onPointerDown(e: PointerEvent): void {
    if (e.button !== 0) return;
    this.downX = e.clientX;
    this.downY = e.clientY;
    this.dragging = false;

    const type = this.hitSpecialObject(e.clientX, e.clientY);
    if (type) {
      this.select(type);
    }
  }

  private onPointerMove(e: PointerEvent): void {
    if (!this.selected || e.buttons !== 1) return;
    const dx = Math.abs(e.clientX - this.downX) + Math.abs(e.clientY - this.downY);
    if (dx > 4) this.dragging = true;
    if (!this.dragging) return;

    const pt = this.hitTerrain(e.clientX, e.clientY);
    if (!pt) return;

    const obj = this.selected === 'jake' ? this.jake : this.selected === 'icosahedron' ? this.icosahedron : this.qubit;
    const yOffset = this.heightOffsets[this.selected];
    obj.group.position.set(pt.x, pt.y + yOffset, pt.z);
    this.selectionBox.update();
  }

  private onPointerUp(e: PointerEvent): void {
    if (e.button !== 0) return;
    if (!this.dragging) {
      const type = this.hitSpecialObject(e.clientX, e.clientY);
      if (!type) this.deselect();
    }
    this.dragging = false;
  }
}
