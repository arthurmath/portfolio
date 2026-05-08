import * as THREE from 'three';
import type { Island } from '../world/Island';
import type { AssetLoader } from '../utils/AssetLoader';
import type { PlacedObject } from '../data/terrain';

let _nextId = 1;
function nextId() { return `obj_${_nextId++}`; }

interface RuntimeObject {
  data: PlacedObject;
  root: THREE.Object3D;
  helper: THREE.BoxHelper;
}

/**
 * Manages GLB objects placed on the terrain.
 * - Click on empty terrain → place new object (in "place" sub-mode)
 * - Click on existing object → select it
 * - Drag selected object over terrain → move it
 * - Delete key / button → remove selected
 */
export class ObjectPlacer {
  /** Model path to place on next click. */
  selectedModelPath = '/models/Pine.glb';
  selectedScale = 1.0;
  selectedHeightOffset = 0.0;

  private placing = false; // "place on click" mode
  private active = false;

  private readonly camera: THREE.Camera;
  private readonly canvas: HTMLElement;
  private readonly island: Island;
  private readonly scene: THREE.Scene;
  private readonly assets: AssetLoader;

  private readonly objects: RuntimeObject[] = [];
  private selected: RuntimeObject | null = null;
  private dragging = false;
  private downX = 0;
  private downY = 0;
  private downTime = 0;

  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();

  /** Ghost preview mesh shown while dragging. */
  private ghost: THREE.Object3D | null = null;
  private ghostLoadingPath: string | null = null;

  private readonly _onPointerDown: (e: PointerEvent) => void;
  private readonly _onPointerMove: (e: PointerEvent) => void;
  private readonly _onPointerUp: (e: PointerEvent) => void;
  private readonly _onKeyDown: (e: KeyboardEvent) => void;

  onSelectionChange?: (obj: PlacedObject | null) => void;

  constructor(
    camera: THREE.Camera,
    canvas: HTMLElement,
    island: Island,
    scene: THREE.Scene,
    assets: AssetLoader,
    initialObjects: PlacedObject[],
  ) {
    this.camera = camera;
    this.canvas = canvas;
    this.island = island;
    this.scene = scene;
    this.assets = assets;

    this._onPointerDown = this.onPointerDown.bind(this);
    this._onPointerMove = this.onPointerMove.bind(this);
    this._onPointerUp = this.onPointerUp.bind(this);
    this._onKeyDown = this.onKeyDown.bind(this);

    for (const obj of initialObjects) this.loadAndAdd(obj);
  }

  setActive(active: boolean): void {
    if (this.active === active) return;
    this.active = active;

    if (active) {
      this.canvas.addEventListener('pointerdown', this._onPointerDown);
      this.canvas.addEventListener('pointermove', this._onPointerMove);
      this.canvas.addEventListener('pointerup', this._onPointerUp);
      this.canvas.addEventListener('pointerleave', this._onPointerUp);
      window.addEventListener('keydown', this._onKeyDown);
    } else {
      this.canvas.removeEventListener('pointerdown', this._onPointerDown);
      this.canvas.removeEventListener('pointermove', this._onPointerMove);
      this.canvas.removeEventListener('pointerup', this._onPointerUp);
      this.canvas.removeEventListener('pointerleave', this._onPointerUp);
      window.removeEventListener('keydown', this._onKeyDown);
      this.deselect();
      this.placing = false;
      this.removeGhost();
    }
  }

  /** Toggle "place on click" mode. */
  setPlacing(on: boolean): void {
    this.placing = on;
    if (on) this.deselect();
  }

  isPlacing(): boolean { return this.placing; }

  deleteSelected(): void {
    if (!this.selected) return;
    const rt = this.selected;
    this.deselect();
    this.scene.remove(rt.root);
    this.scene.remove(rt.helper);
    const idx = this.objects.indexOf(rt);
    if (idx >= 0) this.objects.splice(idx, 1);
  }

  duplicateSelected(): void {
    if (!this.selected) return;
    const src = this.selected.data;
    const copy: PlacedObject = {
      ...src,
      id: nextId(),
      position: [src.position[0] + 0.5, src.position[1], src.position[2] + 0.5],
    };
    this.loadAndAdd(copy);
  }

  setSelectedScale(scale: number): void {
    if (!this.selected) return;
    this.selected.data.scale = scale;
    this.selected.root.scale.setScalar(scale);
    this.selected.helper.update();
  }

  setSelectedRotation(rotY: number): void {
    if (!this.selected) return;
    this.selected.data.rotationY = rotY;
    this.selected.root.rotation.y = rotY;
    this.selected.helper.update();
  }

  setSelectedHeightOffset(offset: number): void {
    if (!this.selected) return;
    const oldOffset = this.selected.data.heightOffset || 0;
    const diff = offset - oldOffset;
    this.selected.data.heightOffset = offset;
    this.selected.data.position[1] += diff;
    this.selected.root.position.y += diff;
    this.selected.helper.update();
  }

  getObjects(): PlacedObject[] {
    return this.objects.map((rt) => ({ ...rt.data }));
  }

  getSelected(): PlacedObject | null {
    return this.selected ? { ...this.selected.data } : null;
  }

  dispose(): void {
    this.setActive(false);
    this.removeGhost();
    for (const rt of this.objects) {
      this.scene.remove(rt.root);
      this.scene.remove(rt.helper);
    }
    this.objects.length = 0;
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

  private hitObject(clientX: number, clientY: number): RuntimeObject | null {
    const rect = this.canvas.getBoundingClientRect();
    this.ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const meshes: THREE.Object3D[] = [];
    for (const rt of this.objects) rt.root.traverse((c) => meshes.push(c));
    const hits = this.raycaster.intersectObjects(meshes, false);
    if (hits.length === 0) return null;
    const hitObj = hits[0].object;
    return this.objects.find((rt) => {
      let cur: THREE.Object3D | null = hitObj;
      while (cur) { if (cur === rt.root) return true; cur = cur.parent; }
      return false;
    }) ?? null;
  }

  private onPointerDown(e: PointerEvent): void {
    if (e.button !== 0) return;
    this.downX = e.clientX;
    this.downY = e.clientY;
    this.downTime = Date.now();
    this.dragging = false;
  }

  private onPointerMove(e: PointerEvent): void {
    // Drag a selected object
    if (this.selected && e.buttons === 1) {
      const dist = Math.abs(e.clientX - this.downX) + Math.abs(e.clientY - this.downY);
      if (dist > 4) {
        this.dragging = true;
        const pt = this.hitTerrain(e.clientX, e.clientY);
        if (pt) this.moveSelected(pt);
      }
    }

    // Ghost preview while placing
    if (this.placing) {
      const pt = this.hitTerrain(e.clientX, e.clientY);
      if (pt) this.updateGhost(pt);
    }
  }

  private onPointerUp(e: PointerEvent): void {
    // Only process left-click releases
    if (e.type !== 'pointerleave' && e.button !== 0) return;

    const elapsed = Date.now() - this.downTime;
    const dist = Math.abs(e.clientX - this.downX) + Math.abs(e.clientY - this.downY);
    const isClick = elapsed < 400 && dist < 10 && !this.dragging;

    this.dragging = false;

    if (!isClick) return;

    if (this.placing) {
      // Place a new object at the click position
      const pt = this.hitTerrain(e.clientX, e.clientY);
      if (pt) this.placeNew(pt);
      return;
    }

    // Select / deselect an existing object
    const rt = this.hitObject(e.clientX, e.clientY);
    if (rt) this.select(rt);
    else this.deselect();
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (e.key === 'Delete' || e.key === 'Backspace') this.deleteSelected();
  }

  private placeNew(pt: THREE.Vector3): void {
    const obj: PlacedObject = {
      id: nextId(),
      modelPath: this.selectedModelPath,
      position: [pt.x, pt.y + this.selectedHeightOffset, pt.z],
      rotationY: 0,
      scale: this.selectedScale,
      heightOffset: this.selectedHeightOffset,
    };
    this.loadAndAdd(obj);
  }

  private async loadAndAdd(obj: PlacedObject): Promise<void> {
    const root = await this.assets.loadModel(obj.modelPath);
    root.position.set(...obj.position);
    root.rotation.y = obj.rotationY;
    root.scale.setScalar(obj.scale);
    root.userData.placedObjectId = obj.id;

    const helper = new THREE.BoxHelper(root, 0x00e5ff);
    helper.visible = false;

    this.scene.add(root);
    this.scene.add(helper);
    this.objects.push({ data: obj, root, helper });
  }

  private moveSelected(pt: THREE.Vector3): void {
    if (!this.selected) return;
    const offset = this.selected.data.heightOffset || 0;
    this.selected.root.position.set(pt.x, pt.y + offset, pt.z);
    this.selected.data.position = [pt.x, pt.y + offset, pt.z];
    this.selected.helper.update();
  }

  private select(rt: RuntimeObject): void {
    this.deselect();
    this.selected = rt;
    rt.helper.visible = true;
    this.onSelectionChange?.(rt.data);
  }

  private deselect(): void {
    if (this.selected) {
      this.selected.helper.visible = false;
      this.selected = null;
      this.onSelectionChange?.(null);
    }
  }

  private async updateGhost(pt: THREE.Vector3): Promise<void> {
    const path = this.selectedModelPath;
    if (!this.ghost && this.ghostLoadingPath !== path) {
      this.ghostLoadingPath = path;
      try {
        const loaded = await this.assets.loadModel(path);
        // Discard if state changed while loading
        if (!this.placing || this.selectedModelPath !== path) return;
        
        const mat = new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.5, wireframe: true });
        loaded.traverse((c) => { if ((c as THREE.Mesh).isMesh) (c as THREE.Mesh).material = mat; });
        this.ghost = loaded;
        this.scene.add(this.ghost);
      } catch {
        return;
      } finally {
        if (this.ghostLoadingPath === path) {
          this.ghostLoadingPath = null;
        }
      }
    }
    
    if (this.ghost) {
      this.ghost.position.set(pt.x, pt.y + this.selectedHeightOffset, pt.z);
      this.ghost.scale.setScalar(this.selectedScale);
    }
  }

  private removeGhost(): void {
    if (this.ghost) {
      disposeGhost(this.ghost);
      this.scene.remove(this.ghost);
      this.ghost = null;
    }
  }
}

function disposeGhost(obj: THREE.Object3D): void {
  obj.traverse((c) => {
    const mesh = c as THREE.Mesh;
    if (mesh.isMesh) {
      // Do NOT dispose geometry, it's shared from the cache.
      // Only dispose the custom ghost material we created.
      const m = mesh.material;
      if (Array.isArray(m)) m.forEach((x) => x.dispose());
      else (m as THREE.Material)?.dispose();
    }
  });
}
