import * as THREE from 'three';
import type { EditorApp, EditorMode } from './EditorApp';
import type { BrushMode } from './TerrainBrush';
import type { PlacedObject } from '../data/terrain';
import type { SpecialObjectType } from './SpecialObjectMover';
import { GlassPanel } from '../world/GlassPanel';

const AVAILABLE_MODELS = [
  { label: 'Pine', path: '/models/Pine.glb' },
  { label: 'Tree', path: '/models/Tree.glb' },
  { label: 'Tree (curved)', path: '/models/Tree_curved.glb' },
  { label: 'Palm Tree', path: '/models/Palm_Tree.glb' },
  { label: 'Maya', path: '/models/maya.glb' },
  { label: 'Osselait', path: '/models/Osselait.glb' },
  { label: 'Bird', path: '/models/seagull.glb' },
];

/**
 * Builds and manages the editor side-panel DOM.
 * Communicates with EditorApp through its public API.
 */
export class EditorUI {
  private readonly root: HTMLElement;
  private readonly app: EditorApp;
  private panel!: HTMLElement;

  // Sections that need refreshing
  private brushSection!: HTMLElement;
  private objectSection!: HTMLElement;
  private panelSection!: HTMLElement;
  private specialSection!: HTMLElement;
  private cameraPathSection!: HTMLElement;
  private waterSection!: HTMLElement;
  private environmentSection!: HTMLElement;

  private statusEl!: HTMLElement;

  constructor(root: HTMLElement, app: EditorApp) {
    this.root = root;
    this.app = app;
  }

  mount(): void {
    this.panel = this.buildPanel();
    this.root.appendChild(this.panel);

    this.app.onModeChange = (mode) => this.onModeChange(mode);
    this.app.placer.onSelectionChange = (obj) => this.onObjectSelected(obj);
    this.app.paneller.onSelectionChange = (id) => this.onPanelSelected(id);
    this.app.specialMover.onSelectionChange = (type) => this.onSpecialSelected(type);
    this.app.pathMover.onSelectionChange = (index, type) => this.onPathPointSelected(index, type);
  }

  unmount(): void {
    this.panel?.remove();
  }

  // ─── Build DOM ───────────────────────────────────────────────────────────────

  private buildPanel(): HTMLElement {
    const panel = el('div', 'ep-panel');
    // Assign early so onModeChange() can querySelector on it during init
    this.panel = panel;

    // ── Header
    const header = el('div', 'ep-header');
    header.innerHTML = `<span class="ep-logo">✦</span> Terrain Editor`;
    panel.appendChild(header);

    // ── Mode buttons
    panel.appendChild(this.buildModeBar());

    // ── Brush section
    this.brushSection = this.buildBrushSection();
    panel.appendChild(this.brushSection);

    // ── Objects section
    this.objectSection = this.buildObjectSection();
    panel.appendChild(this.objectSection);

    // ── Panels section
    this.panelSection = this.buildPanelSection();
    panel.appendChild(this.panelSection);

    // ── Special section
    this.specialSection = this.buildSpecialSection();
    panel.appendChild(this.specialSection);

    // ── Camera Path section
    this.cameraPathSection = this.buildCameraPathSection();
    panel.appendChild(this.cameraPathSection);

    // ── Water section
    this.waterSection = this.buildWaterSection();
    panel.appendChild(this.waterSection);

    // ── Environment section
    this.environmentSection = this.buildEnvironmentSection();
    panel.appendChild(this.environmentSection);

    // ── Data section
    panel.appendChild(this.buildDataSection());

    // ── Status bar
    this.statusEl = el('div', 'ep-status');
    this.statusEl.textContent = 'Ready';
    panel.appendChild(this.statusEl);

    this.onModeChange('view');
    return panel;
  }

  private buildModeBar(): HTMLElement {
    const bar = el('div', 'ep-mode-bar');
    const modes: { id: EditorMode; label: string; icon: string }[] = [
      { id: 'view', label: 'View', icon: '👁' },
      { id: 'sculpt', label: 'Sculpt', icon: '⛏' },
      { id: 'objects', label: 'Objects', icon: '📦' },
      { id: 'panels', label: 'Panels', icon: '🪟' },
      { id: 'special', label: 'Special', icon: '⭐' },
      { id: 'camerapath', label: 'Camera', icon: '🎥' },
      { id: 'water', label: 'Water', icon: '🌊' },
      { id: 'environment', label: 'Env', icon: '☁️' },
    ];
    for (const m of modes) {
      const btn = el('button', 'ep-mode-btn');
      btn.dataset.mode = m.id;
      btn.innerHTML = `<span>${m.icon}</span>${m.label}`;
      btn.addEventListener('click', () => this.app.setMode(m.id));
      bar.appendChild(btn);
    }
    return bar;
  }

  private buildBrushSection(): HTMLElement {
    const sec = el('div', 'ep-section');
    sec.appendChild(sectionTitle('Brush'));

    const brushModes: { id: BrushMode; label: string }[] = [
      { id: 'raise', label: '▲ Raise' },
      { id: 'lower', label: '▼ Lower' },
      { id: 'smooth', label: '≈ Smooth' },
      { id: 'flatten', label: '─ Flatten' },
    ];
    const modeRow = el('div', 'ep-btn-row');
    for (const bm of brushModes) {
      const btn = el('button', 'ep-chip');
      btn.dataset.brushMode = bm.id;
      btn.textContent = bm.label;
      btn.addEventListener('click', () => {
        this.app.brush.mode = bm.id;
        modeRow.querySelectorAll<HTMLElement>('[data-brush-mode]').forEach(
          (b) => b.classList.toggle('active', b.dataset.brushMode === bm.id)
        );
      });
      if (bm.id === 'raise') btn.classList.add('active');
      modeRow.appendChild(btn);
    }
    sec.appendChild(modeRow);

    sec.appendChild(slider({
      label: 'Radius',
      min: 0.3, max: 8, step: 0.1,
      value: this.app.brush.radius,
      fmt: (v) => `${v.toFixed(1)} u`,
      onChange: (v) => {
        this.app.brush.radius = v;
        this.app.brush.updateCursorRadius();
      },
    }));

    sec.appendChild(slider({
      label: 'Strength',
      min: 0.005, max: 0.15, step: 0.005,
      value: this.app.brush.strength,
      fmt: (v) => v.toFixed(3),
      onChange: (v) => { this.app.brush.strength = v; },
    }));

    const rebuildBtn = el('button', 'ep-btn ep-btn--secondary');
    rebuildBtn.textContent = '🌿 Rebuild Grass';
    rebuildBtn.addEventListener('click', () => {
      rebuildBtn.textContent = '⏳ Rebuilding…';
      rebuildBtn.setAttribute('disabled', '');
      setTimeout(() => {
        this.app.rebuildGrass();
        rebuildBtn.textContent = '🌿 Rebuild Grass';
        rebuildBtn.removeAttribute('disabled');
        this.setStatus('Grass rebuilt.');
      }, 50);
    });
    sec.appendChild(rebuildBtn);

    return sec;
  }

  private buildObjectSection(): HTMLElement {
    const sec = el('div', 'ep-section');
    sec.appendChild(sectionTitle('Objects'));

    // Model picker
    const modelLabel = el('label', 'ep-label');
    modelLabel.textContent = 'Model';
    sec.appendChild(modelLabel);

    const select = document.createElement('select');
    select.className = 'ep-select';
    for (const m of AVAILABLE_MODELS) {
      const opt = document.createElement('option');
      opt.value = m.path;
      opt.textContent = m.label;
      select.appendChild(opt);
    }
    select.addEventListener('change', () => {
      this.app.placer.selectedModelPath = select.value;
      // Invalidate ghost
      (this.app.placer as any).removeGhost?.();
    });
    sec.appendChild(select);

    sec.appendChild(slider({
      label: 'Scale',
      min: 0.05, max: 5, step: 0.05,
      value: 1,
      fmt: (v) => `×${v.toFixed(2)}`,
      onChange: (v) => {
        this.app.placer.selectedScale = v;
        this.app.placer.setSelectedScale(v);
      },
    }));

    sec.appendChild(slider({
      label: 'Rotation Y',
      min: 0, max: Math.PI * 2, step: 0.05,
      value: 0,
      fmt: (v) => `${Math.round(v * 180 / Math.PI)}°`,
      onChange: (v) => { this.app.placer.setSelectedRotation(v); },
    }));

    sec.appendChild(slider({
      label: 'Height Offset',
      min: -2, max: 2, step: 0.05,
      value: 0,
      fmt: (v) => `${v > 0 ? '+' : ''}${v.toFixed(2)}`,
      onChange: (v) => {
        this.app.placer.selectedHeightOffset = v;
        this.app.placer.setSelectedHeightOffset(v);
      },
    }));

    // Place / select toggle
    const placeBtn = el('button', 'ep-btn');
    placeBtn.textContent = '＋ Place on Click';
    placeBtn.addEventListener('click', () => {
      const on = !this.app.placer.isPlacing();
      this.app.placer.setPlacing(on);
      placeBtn.classList.toggle('active', on);
      placeBtn.textContent = on ? '✕ Cancel Placing' : '＋ Place on Click';
    });
    sec.appendChild(placeBtn);

    // Selected info
    const selInfo = el('div', 'ep-info');
    selInfo.id = 'ep-obj-info';
    selInfo.textContent = 'Nothing selected — click an object';
    sec.appendChild(selInfo);

    const actRow = el('div', 'ep-btn-row');

    const dupBtn = el('button', 'ep-chip');
    dupBtn.textContent = '⧉ Duplicate';
    dupBtn.addEventListener('click', () => this.app.placer.duplicateSelected());
    actRow.appendChild(dupBtn);

    const delBtn = el('button', 'ep-chip ep-chip--danger');
    delBtn.textContent = '✕ Delete';
    delBtn.addEventListener('click', () => this.app.placer.deleteSelected());
    actRow.appendChild(delBtn);

    sec.appendChild(actRow);
    return sec;
  }

  private buildPanelSection(): HTMLElement {
    const sec = el('div', 'ep-section');
    sec.appendChild(sectionTitle('Glass Panels'));

    const hint = el('div', 'ep-info');
    hint.innerHTML = 'Click a glass panel to select.<br>Use buttons below to move or rotate.';
    sec.appendChild(hint);

    const modeRow = el('div', 'ep-btn-row');
    const moveBtn = el('button', 'ep-chip active');
    moveBtn.textContent = '✢ Move';
    const rotBtn = el('button', 'ep-chip');
    rotBtn.textContent = '🔄 Rotate';

    moveBtn.addEventListener('click', () => {
      this.app.paneller.setTransformMode('translate');
      moveBtn.classList.add('active');
      rotBtn.classList.remove('active');
    });
    rotBtn.addEventListener('click', () => {
      this.app.paneller.setTransformMode('rotate');
      rotBtn.classList.add('active');
      moveBtn.classList.remove('active');
    });

    modeRow.appendChild(moveBtn);
    modeRow.appendChild(rotBtn);
    sec.appendChild(modeRow);

    const selInfo = el('div', 'ep-info ep-info--highlight');
    selInfo.id = 'ep-panel-info';
    selInfo.textContent = 'Nothing selected';
    sec.appendChild(selInfo);

    // ── Material controls (all panels share one material) ──────────────────
    const matTitle = el('div', 'ep-info');
    matTitle.style.cssText = 'margin-top:10px;font-weight:600;color:var(--ep-accent,#7ec8e3);';
    matTitle.textContent = 'Material (all panels)';
    sec.appendChild(matTitle);

    const params = GlassPanel.getGlassParams();
    const defaultParams = params ?? { color: '#9ab8cc', opacity: 0.55, roughness: 0.12, metalness: 0.05, reflectivity: 0.6 };

    sec.appendChild(toggle({
      label: 'Visible',
      value: true,
      onChange: (v) => {
        this.app.glassPanels.forEach((p) => { p.group.visible = v; });
      },
    }));

    sec.appendChild(colorPicker({
      label: 'Glass Color',
      value: defaultParams.color,
      onChange: (v) => { GlassPanel.setGlassColor(v); },
    }));

    sec.appendChild(slider({
      label: 'Opacity',
      min: 0, max: 1, step: 0.01,
      value: defaultParams.opacity,
      fmt: (v) => v.toFixed(2),
      onChange: (v) => { GlassPanel.setGlassOpacity(v); },
    }));

    sec.appendChild(slider({
      label: 'Roughness',
      min: 0, max: 1, step: 0.01,
      value: defaultParams.roughness,
      fmt: (v) => v.toFixed(2),
      onChange: (v) => { GlassPanel.setGlassRoughness(v); },
    }));

    sec.appendChild(slider({
      label: 'Metalness',
      min: 0, max: 1, step: 0.01,
      value: defaultParams.metalness,
      fmt: (v) => v.toFixed(2),
      onChange: (v) => { GlassPanel.setGlassMetalness(v); },
    }));

    sec.appendChild(slider({
      label: 'Reflectivity',
      min: 0, max: 1, step: 0.01,
      value: defaultParams.reflectivity,
      fmt: (v) => v.toFixed(2),
      onChange: (v) => { GlassPanel.setGlassReflectivity(v); },
    }));

    return sec;
  }

  private buildSpecialSection(): HTMLElement {
    const sec = el('div', 'ep-section');
    sec.appendChild(sectionTitle('Special Objects'));

    const hint = el('div', 'ep-info');
    hint.innerHTML = 'Click Jake, the Icosahedron or the Qubit to select,<br>then drag to reposition them.';
    sec.appendChild(hint);

    sec.appendChild(slider({
      label: 'Rotation Y',
      min: 0, max: Math.PI * 2, step: 0.05,
      value: 0,
      fmt: (v) => `${Math.round(v * 180 / Math.PI)}°`,
      onChange: (v) => { this.app.specialMover.setSelectedRotation(v); },
    }));

    sec.appendChild(slider({
      label: 'Scale',
      min: 0.1, max: 5, step: 0.05,
      value: 1,
      fmt: (v) => `×${v.toFixed(2)}`,
      onChange: (v) => { this.app.specialMover.setSelectedScale(v); },
    }));

    sec.appendChild(slider({
      label: 'Height Offset',
      min: -2, max: 10, step: 0.05,
      value: 0,
      fmt: (v) => `${v > 0 ? '+' : ''}${v.toFixed(2)}`,
      onChange: (v) => { this.app.specialMover.setSelectedHeightOffset(v); },
    }));

    const selInfo = el('div', 'ep-info ep-info--highlight');
    selInfo.id = 'ep-special-info';
    selInfo.textContent = 'Nothing selected';
    sec.appendChild(selInfo);

    return sec;
  }

  private buildCameraPathSection(): HTMLElement {
    const sec = el('div', 'ep-section');
    sec.appendChild(sectionTitle('Camera Path'));

    const hint = el('div', 'ep-info');
    hint.innerHTML = 'Drag green/red points to edit X/Z.<br>Use slider for Y height.';
    sec.appendChild(hint);

    const actRow = el('div', 'ep-btn-row');
    const addBtn = el('button', 'ep-chip');
    addBtn.textContent = '＋ Add Point at Camera';
    addBtn.addEventListener('click', () => {
      const pos = this.app.camera.position;
      const target = new THREE.Vector3();
      this.app.camera.getWorldDirection(target);
      target.multiplyScalar(5).add(pos);
      this.app.pathMover.addPoint([pos.x, pos.y, pos.z], [target.x, target.y, target.z]);
    });
    actRow.appendChild(addBtn);

    const delBtn = el('button', 'ep-chip ep-chip--danger');
    delBtn.textContent = '✕ Delete Selected';
    delBtn.addEventListener('click', () => {
      this.app.pathMover.deleteSelected();
    });
    actRow.appendChild(delBtn);
    sec.appendChild(actRow);

    sec.appendChild(slider({
      label: 'Height (Y)',
      min: -20, max: 20, step: 0.5,
      value: 0,
      fmt: (v) => `${v.toFixed(1)} u`,
      onChange: (v) => { this.app.pathMover.updateSelectedY(v); },
    }));

    sec.appendChild(slider({
      label: 'Roll (Z)',
      min: -Math.PI, max: Math.PI, step: 0.05,
      value: 0,
      fmt: (v) => `${Math.round(v * 180 / Math.PI)}°`,
      onChange: (v) => { this.app.pathMover.updateSelectedRoll(v); },
    }));

    const selInfo = el('div', 'ep-info ep-info--highlight');
    selInfo.id = 'ep-cam-info';
    selInfo.textContent = 'Nothing selected';
    sec.appendChild(selInfo);

    return sec;
  }

  private buildWaterSection(): HTMLElement {
    const sec = el('div', 'ep-section');
    sec.appendChild(sectionTitle('Water'));

    const uniforms = this.app.water.mat.uniforms;

    sec.appendChild(slider({
      label: 'Resolution',
      min: 10, max: 2048, step: 32,
      value: this.app.water.resolution,
      fmt: (v) => `${v}×${v}`,
      onChange: (v) => { this.app.water.setResolution(v); },
    }));

    sec.appendChild(slider({
      label: 'Opacity',
      min: 0, max: 1, step: 0.01,
      value: uniforms.uOpacity.value,
      fmt: (v) => v.toFixed(2),
      onChange: (v) => { uniforms.uOpacity.value = v; },
    }));

    sec.appendChild(slider({
      label: 'Waves Amplitude',
      min: 0, max: 0.5, step: 0.001,
      value: uniforms.uWavesAmplitude.value,
      fmt: (v) => v.toFixed(3),
      onChange: (v) => { uniforms.uWavesAmplitude.value = v; },
    }));

    sec.appendChild(slider({
      label: 'Waves Frequency',
      min: 0, max: 5, step: 0.01,
      value: uniforms.uWavesFrequency.value,
      fmt: (v) => v.toFixed(2),
      onChange: (v) => { uniforms.uWavesFrequency.value = v; },
    }));

    sec.appendChild(slider({
      label: 'Waves Persistence',
      min: 0, max: 1, step: 0.01,
      value: uniforms.uWavesPersistence.value,
      fmt: (v) => v.toFixed(2),
      onChange: (v) => { uniforms.uWavesPersistence.value = v; },
    }));

    sec.appendChild(slider({
      label: 'Waves Lacunarity',
      min: 1, max: 5, step: 0.01,
      value: uniforms.uWavesLacunarity.value,
      fmt: (v) => v.toFixed(2),
      onChange: (v) => { uniforms.uWavesLacunarity.value = v; },
    }));

    sec.appendChild(slider({
      label: 'Waves Iterations',
      min: 1, max: 20, step: 1,
      value: uniforms.uWavesIterations.value,
      fmt: (v) => Math.round(v).toString(),
      onChange: (v) => { uniforms.uWavesIterations.value = Math.round(v); },
    }));

    sec.appendChild(slider({
      label: 'Waves Speed',
      min: 0, max: 2, step: 0.01,
      value: uniforms.uWavesSpeed.value,
      fmt: (v) => v.toFixed(2),
      onChange: (v) => { uniforms.uWavesSpeed.value = v; },
    }));

    sec.appendChild(colorPicker({
      label: 'Trough Color',
      value: '#' + uniforms.uTroughColor.value.getHexString(),
      onChange: (v) => { uniforms.uTroughColor.value.set(v); },
    }));

    sec.appendChild(colorPicker({
      label: 'Surface Color',
      value: '#' + uniforms.uSurfaceColor.value.getHexString(),
      onChange: (v) => { uniforms.uSurfaceColor.value.set(v); },
    }));

    sec.appendChild(colorPicker({
      label: 'Peak Color',
      value: '#' + uniforms.uPeakColor.value.getHexString(),
      onChange: (v) => { uniforms.uPeakColor.value.set(v); },
    }));

    sec.appendChild(slider({
      label: 'Peak Threshold',
      min: -0.5, max: 0.5, step: 0.01,
      value: uniforms.uPeakThreshold.value,
      fmt: (v) => v.toFixed(2),
      onChange: (v) => { uniforms.uPeakThreshold.value = v; },
    }));

    sec.appendChild(slider({
      label: 'Trough Threshold',
      min: -0.5, max: 0.5, step: 0.01,
      value: uniforms.uTroughThreshold.value,
      fmt: (v) => v.toFixed(2),
      onChange: (v) => { uniforms.uTroughThreshold.value = v; },
    }));

    sec.appendChild(slider({
      label: 'Fresnel Scale',
      min: 0, max: 2, step: 0.01,
      value: uniforms.uFresnelScale.value,
      fmt: (v) => v.toFixed(2),
      onChange: (v) => { uniforms.uFresnelScale.value = v; },
    }));

    sec.appendChild(slider({
      label: 'Fresnel Power',
      min: 0, max: 5, step: 0.1,
      value: uniforms.uFresnelPower.value,
      fmt: (v) => v.toFixed(1),
      onChange: (v) => { uniforms.uFresnelPower.value = v; },
    }));

    return sec;
  }

  private buildEnvironmentSection(): HTMLElement {
    const sec = el('div', 'ep-section');
    sec.appendChild(sectionTitle('Environment'));

    sec.appendChild(colorPicker({
      label: 'Sky Background',
      value: '#' + (this.app.scene.background as THREE.Color).getHexString(),
      onChange: (v) => {
        this.app.sky.setBackgroundColor(v);
        if (this.app.scene.fog) {
          (this.app.scene.fog as THREE.FogExp2).color.set(v);
        }
      },
    }));

    sec.appendChild(slider({
      label: 'Fog Density',
      min: 0, max: 0.05, step: 0.001,
      value: (this.app.scene.fog as THREE.FogExp2)?.density ?? 0,
      fmt: (v) => v.toFixed(3),
      onChange: (v) => {
        if (!this.app.scene.fog) {
          const color = (this.app.scene.background as THREE.Color) || new THREE.Color('#ffffff');
          this.app.scene.fog = new THREE.FogExp2(color, v);
        } else {
          (this.app.scene.fog as THREE.FogExp2).density = v;
        }
      },
    }));

    sec.appendChild(slider({
      label: 'Pan Limit',
      min: 0, max: 50, step: 1,
      value: (this.app as any).controls.panLimit,
      fmt: (v) => `${Math.round(v)} u`,
      onChange: (v) => {
        (this.app as any).controls.panLimit = v;
      },
    }));

    return sec;
  }

  private buildDataSection(): HTMLElement {
    const sec = el('div', 'ep-section ep-section--data');
    sec.appendChild(sectionTitle('Save'));

    const saveBtn = el('button', 'ep-btn ep-btn--primary');
    saveBtn.textContent = '💾 Save to Files';
    saveBtn.addEventListener('click', async () => {
      saveBtn.setAttribute('disabled', '');
      saveBtn.textContent = '⏳ Saving…';
      try {
        await this.app.saveToFiles();
        this.setStatus('✓ Saved! Vite HMR will reload the data files.');
        saveBtn.textContent = '✓ Saved';
        setTimeout(() => { saveBtn.textContent = '💾 Save to Files'; }, 2000);
      } catch (err) {
        this.setStatus(`✗ Save failed: ${err}`);
        saveBtn.textContent = '💾 Save to Files';
      } finally {
        saveBtn.removeAttribute('disabled');
      }
    });
    sec.appendChild(saveBtn);

    const exportBtn = el('button', 'ep-btn ep-btn--secondary');
    exportBtn.textContent = '↗ Copy JSON to Clipboard';
    exportBtn.addEventListener('click', async () => {
      const state = {
        terrain: this.app.generateTerrainTS(),
        stops: this.app.generateStopsTS(),
      };
      await navigator.clipboard.writeText(JSON.stringify(state, null, 2));
      this.setStatus('Copied to clipboard!');
    });
    sec.appendChild(exportBtn);

    return sec;
  }

  // ─── Event Handlers ──────────────────────────────────────────────────────────

  private onModeChange(mode: EditorMode): void {
    // Update mode buttons
    this.panel.querySelectorAll<HTMLElement>('[data-mode]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === mode);
    });

    // Show/hide sections
    this.brushSection.classList.toggle('ep-section--hidden', mode !== 'sculpt');
    this.objectSection.classList.toggle('ep-section--hidden', mode !== 'objects');
    this.panelSection.classList.toggle('ep-section--hidden', mode !== 'panels');
    this.specialSection.classList.toggle('ep-section--hidden', mode !== 'special');
    this.cameraPathSection.classList.toggle('ep-section--hidden', mode !== 'camerapath');
    this.waterSection.classList.toggle('ep-section--hidden', mode !== 'water');
    this.environmentSection.classList.toggle('ep-section--hidden', mode !== 'environment');
  }

  private onObjectSelected(obj: PlacedObject | null): void {
    const info = this.panel.querySelector<HTMLElement>('#ep-obj-info');
    if (!info) return;
    info.textContent = obj
      ? `Selected: ${obj.modelPath.split('/').pop()} [${obj.id}]`
      : 'Nothing selected — click an object';
  }

  private onPanelSelected(id: string | null): void {
    const info = this.panel.querySelector<HTMLElement>('#ep-panel-info');
    if (!info) return;
    info.textContent = id ? `Selected: ${id}` : 'Nothing selected';
  }

  private onSpecialSelected(type: SpecialObjectType | null): void {
    const info = this.panel.querySelector<HTMLElement>('#ep-special-info');
    if (!info) return;
    info.textContent = type ? `Selected: ${type}` : 'Nothing selected';

    // Update rotation and scale sliders to match selected object
    if (type) {
      const rot = this.app.specialMover.getSelectedRotation();
      const scale = this.app.specialMover.getSelectedScale();
      const height = this.app.specialMover.getSelectedHeightOffset();

      const sliders = this.specialSection.querySelectorAll<HTMLInputElement>('input[type="range"]');
      const valEls = this.specialSection.querySelectorAll<HTMLElement>('.ep-value');

      if (sliders.length >= 3 && valEls.length >= 3) {
        // Rotation
        sliders[0].value = String(rot);
        valEls[0].textContent = `${Math.round(rot * 180 / Math.PI)}°`;

        // Scale
        sliders[1].value = String(scale);
        valEls[1].textContent = `×${scale.toFixed(2)}`;

        // Height
        sliders[2].value = String(height);
        valEls[2].textContent = `${height > 0 ? '+' : ''}${height.toFixed(2)}`;
      }
    }
  }

  private onPathPointSelected(index: number | null, type: 'position' | 'lookAt' | null): void {
    const info = this.panel.querySelector<HTMLElement>('#ep-cam-info');
    if (!info) return;
    info.textContent = index !== null ? `Selected: Point ${index} (${type})` : 'Nothing selected';

    if (index !== null && type !== null) {
      const p = this.app.pathMover.getPoints()[index];
      const point = p[type];
      const sliders = this.cameraPathSection.querySelectorAll<HTMLInputElement>('input[type="range"]');
      const valEls = this.cameraPathSection.querySelectorAll<HTMLElement>('.ep-value');

      if (sliders.length >= 2 && valEls.length >= 2) {
        sliders[0].value = String(point[1]);
        valEls[0].textContent = `${point[1].toFixed(1)} u`;

        const roll = p.roll ?? 0;
        sliders[1].value = String(roll);
        valEls[1].textContent = `${Math.round(roll * 180 / Math.PI)}°`;
      }
    }
  }

  private setStatus(msg: string): void {
    this.statusEl.textContent = msg;
    clearTimeout((this as any)._statusTimer);
    (this as any)._statusTimer = setTimeout(() => {
      this.statusEl.textContent = 'Ready';
    }, 4000);
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  return e;
}

function sectionTitle(text: string): HTMLElement {
  const h = el('h3', 'ep-section-title');
  h.textContent = text;
  return h;
}

interface SliderOpts {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  fmt: (v: number) => string;
  onChange: (v: number) => void;
}

function slider(opts: SliderOpts): HTMLElement {
  const wrap = el('div', 'ep-slider-wrap');

  const row = el('div', 'ep-slider-row');
  const labelEl = el('span', 'ep-label');
  labelEl.textContent = opts.label;
  const valEl = el('span', 'ep-value');
  valEl.textContent = opts.fmt(opts.value);
  row.appendChild(labelEl);
  row.appendChild(valEl);

  const input = document.createElement('input');
  input.type = 'range';
  input.className = 'ep-range';
  input.min = String(opts.min);
  input.max = String(opts.max);
  input.step = String(opts.step);
  input.value = String(opts.value);
  input.addEventListener('input', () => {
    const v = Number(input.value);
    valEl.textContent = opts.fmt(v);
    opts.onChange(v);
  });

  wrap.appendChild(row);
  wrap.appendChild(input);
  return wrap;
}

interface ToggleOpts {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}

function toggle(opts: ToggleOpts): HTMLElement {
  const wrap = el('div', 'ep-slider-wrap');

  const row = el('div', 'ep-slider-row');
  const labelEl = el('span', 'ep-label');
  labelEl.textContent = opts.label;
  row.appendChild(labelEl);

  const btn = el('button', opts.value ? 'ep-chip active' : 'ep-chip');
  btn.textContent = opts.value ? 'On' : 'Off';
  btn.style.minWidth = '46px';
  btn.addEventListener('click', () => {
    const next = btn.textContent === 'Off';
    btn.textContent = next ? 'On' : 'Off';
    btn.classList.toggle('active', next);
    opts.onChange(next);
  });
  row.appendChild(btn);

  wrap.appendChild(row);
  return wrap;
}

interface ColorPickerOpts {
  label: string;
  value: string;
  onChange: (v: string) => void;
}

function colorPicker(opts: ColorPickerOpts): HTMLElement {
  const wrap = el('div', 'ep-slider-wrap');

  const row = el('div', 'ep-slider-row');
  const labelEl = el('span', 'ep-label');
  labelEl.textContent = opts.label;
  const valEl = el('span', 'ep-value');
  valEl.textContent = opts.value;
  row.appendChild(labelEl);
  row.appendChild(valEl);

  const input = document.createElement('input');
  input.type = 'color';
  input.className = 'ep-color-input';
  input.value = opts.value;
  input.style.width = '100%';
  input.style.height = '24px';
  input.style.border = 'none';
  input.style.background = 'transparent';
  input.style.cursor = 'pointer';

  input.addEventListener('input', () => {
    valEl.textContent = input.value;
    opts.onChange(input.value);
  });

  wrap.appendChild(row);
  wrap.appendChild(input);
  return wrap;
}
