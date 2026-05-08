import type { EditorApp, EditorMode } from './EditorApp';
import type { BrushMode } from './TerrainBrush';
import type { PlacedObject } from '../data/terrain';

const AVAILABLE_MODELS = [
  { label: 'Pine', path: '/models/Pine.glb' },
  { label: 'Tree', path: '/models/Tree.glb' },
  { label: 'Tree (curved)', path: '/models/Tree_curved.glb' },
  { label: 'Maya', path: '/models/maya.glb' },
  { label: 'Osselait', path: '/models/Osselait.glb' },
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
  private stopSection!: HTMLElement;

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
    this.app.stopper.onSelectionChange = (id) => this.onStopSelected(id);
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

    // ── Stops section
    this.stopSection = this.buildStopSection();
    panel.appendChild(this.stopSection);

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
      { id: 'view',    label: 'View',    icon: '👁' },
      { id: 'sculpt',  label: 'Sculpt',  icon: '⛏' },
      { id: 'objects', label: 'Objects', icon: '📦' },
      { id: 'stops',   label: 'Stops',   icon: '◆' },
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
      { id: 'raise',   label: '▲ Raise' },
      { id: 'lower',   label: '▼ Lower' },
      { id: 'smooth',  label: '≈ Smooth' },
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

  private buildStopSection(): HTMLElement {
    const sec = el('div', 'ep-section');
    sec.appendChild(sectionTitle('Stops'));

    const hint = el('div', 'ep-info');
    hint.innerHTML = 'Click a stop marker to select,<br>then drag to reposition it.';
    sec.appendChild(hint);

    const selInfo = el('div', 'ep-info ep-info--highlight');
    selInfo.id = 'ep-stop-info';
    selInfo.textContent = 'Nothing selected';
    sec.appendChild(selInfo);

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
    this.stopSection.classList.toggle('ep-section--hidden', mode !== 'stops');
  }

  private onObjectSelected(obj: PlacedObject | null): void {
    const info = this.panel.querySelector<HTMLElement>('#ep-obj-info');
    if (!info) return;
    info.textContent = obj
      ? `Selected: ${obj.modelPath.split('/').pop()} [${obj.id}]`
      : 'Nothing selected — click an object';
  }

  private onStopSelected(id: string | null): void {
    const info = this.panel.querySelector<HTMLElement>('#ep-stop-info');
    if (!info) return;
    info.textContent = id ? `Selected: ${id}` : 'Nothing selected';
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
