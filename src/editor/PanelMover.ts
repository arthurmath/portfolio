import * as THREE from 'three';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import type { GlassPanel } from '../world/GlassPanel';
import type { Section } from '../types';

/**
 * Lets the user move and rotate glass panels in the scene.
 */
export class PanelMover {
  private active = false;
  private selectedId: string | null = null;

  private readonly camera: THREE.Camera;
  private readonly canvas: HTMLElement;
  private readonly scene: THREE.Scene;
  private readonly panels: Map<string, GlassPanel>;
  private readonly sections: Section[];

  private readonly transformControls: TransformControls;
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();

  private readonly _onPointerDown: (e: PointerEvent) => void;

  onSelectionChange?: (id: string | null) => void;

  constructor(
    camera: THREE.Camera,
    canvas: HTMLElement,
    scene: THREE.Scene,
    panels: Map<string, GlassPanel>,
    sections: Section[],
  ) {
    this.camera = camera;
    this.canvas = canvas;
    this.scene = scene;
    this.panels = panels;
    this.sections = sections;

    this.transformControls = new TransformControls(this.camera, this.canvas);
    this.transformControls.setMode('translate');
    this.scene.add(this.transformControls.getHelper());

    this.transformControls.addEventListener('dragging-changed', (event) => {
      // Disable camera controls while dragging
      // This will be handled by EditorApp
    });

    this.transformControls.addEventListener('change', () => {
      if (this.selectedId) {
        const panel = this.panels.get(this.selectedId);
        const section = this.sections.find(s => s.id === this.selectedId);
        if (panel && section) {
          section.panelPosition = panel.group.position.toArray() as [number, number, number];
          section.panelRotation = [
            panel.group.rotation.x,
            panel.group.rotation.y,
            panel.group.rotation.z,
          ] as [number, number, number];
        }
      }
    });

    this._onPointerDown = this.onPointerDown.bind(this);
  }

  setActive(active: boolean): void {
    if (this.active === active) return;
    this.active = active;

    if (active) {
      this.canvas.addEventListener('pointerdown', this._onPointerDown);
      this.scene.add(this.transformControls.getHelper());
    } else {
      this.canvas.removeEventListener('pointerdown', this._onPointerDown);
      this.deselect();
      this.scene.remove(this.transformControls.getHelper());
    }
  }

  setTransformMode(mode: 'translate' | 'rotate'): void {
    this.transformControls.setMode(mode);
  }

  isDragging(): boolean {
    return this.transformControls.dragging;
  }

  getSections(): Section[] {
    return this.sections;
  }

  dispose(): void {
    this.setActive(false);
    this.transformControls.dispose();
  }

  private onPointerDown(e: PointerEvent): void {
    if (e.button !== 0 || this.transformControls.dragging) return;

    const id = this.hitPanel(e.clientX, e.clientY);
    if (id) {
      this.select(id);
    } else if (!this.transformControls.dragging) {
      this.deselect();
    }
  }

  private hitPanel(clientX: number, clientY: number): string | null {
    const rect = this.canvas.getBoundingClientRect();
    this.ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.ndc, this.camera);

    const targets: THREE.Object3D[] = [];
    this.panels.forEach(p => targets.push(p.group));

    const hits = this.raycaster.intersectObjects(targets, true);
    if (hits.length === 0) return null;

    let cur: THREE.Object3D | null = hits[0].object;
    while (cur) {
      for (const [id, panel] of this.panels.entries()) {
        if (cur === panel.group) return id;
      }
      cur = cur.parent;
    }
    return null;
  }

  private select(id: string): void {
    this.selectedId = id;
    const panel = this.panels.get(id);
    if (panel) {
      this.transformControls.attach(panel.group);
    }
    this.onSelectionChange?.(id);
  }

  private deselect(): void {
    this.selectedId = null;
    this.transformControls.detach();
    this.onSelectionChange?.(null);
  }
}
