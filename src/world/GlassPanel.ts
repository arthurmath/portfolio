import * as THREE from 'three';
import type { Section } from '../types';

// ─── Layout constants ────────────────────────────────────────────────────────
const PANEL_W = 2.4;   // world units wide
const PANEL_H = 1.8;   // world units tall
const PANEL_DEPTH = 0.04;  // glass thickness
const PANEL_RADIUS = 0.12;  // corner radius
export const PANEL_DISTANCE = 4.0;   // units in front of the camera

const CANVAS_W = 800;
const CANVAS_H = 600;

/**
 * A 3D frosted-glass info panel rendered entirely in WebGL.
 */
export class GlassPanel {
  readonly group: THREE.Group;

  private readonly glassMesh: THREE.Mesh;
  private readonly canvasTex: THREE.CanvasTexture;
  private readonly offscreenCanvas: HTMLCanvasElement;
  private readonly contentMat: THREE.MeshBasicMaterial;

  private static sharedGlassGeo: THREE.BufferGeometry | null = null;
  private static sharedGlassMat: THREE.MeshPhysicalMaterial | null = null;
  private static sharedRimGeo: THREE.BufferGeometry | null = null;
  private static sharedRimMat: THREE.MeshStandardMaterial | null = null;
  private static sharedContentGeo: THREE.PlaneGeometry | null = null;

  constructor(scene: THREE.Scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);

    // ── Glass pane ─────────────────────────────────────────────────────────
    if (!GlassPanel.sharedGlassGeo) {
      GlassPanel.sharedGlassGeo = GlassPanel.extrudeRoundedRect(PANEL_W, PANEL_H, PANEL_RADIUS, PANEL_DEPTH);
    }
    if (!GlassPanel.sharedGlassMat) {
      GlassPanel.sharedGlassMat = new THREE.MeshPhysicalMaterial({
        roughness: 0.12,
        transparent: true,
        opacity: 0.55,
        color: 0x9ab8cc,
        metalness: 0.05,
        reflectivity: 0.6,
        side: THREE.FrontSide,
      });
    }
    this.glassMesh = new THREE.Mesh(GlassPanel.sharedGlassGeo, GlassPanel.sharedGlassMat);
    this.group.add(this.glassMesh);

    // ── Rim / edge glow ────────────────────────────────────────────────────
    if (!GlassPanel.sharedRimGeo) {
      GlassPanel.sharedRimGeo = GlassPanel.extrudeRoundedRect(
        PANEL_W + 0.018, PANEL_H + 0.018, PANEL_RADIUS + 0.009, 0.008,
      );
    }
    if (!GlassPanel.sharedRimMat) {
      GlassPanel.sharedRimMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: new THREE.Color(0xaad4f0),
        emissiveIntensity: 0.6,
        transparent: true,
        opacity: 0.28,
        roughness: 0.05,
        side: THREE.FrontSide,
      });
    }
    const rimMesh = new THREE.Mesh(GlassPanel.sharedRimGeo, GlassPanel.sharedRimMat);
    rimMesh.position.z = -0.003;
    this.group.add(rimMesh);

    // ── Canvas content layer ───────────────────────────────────────────────
    this.offscreenCanvas = document.createElement('canvas');
    this.offscreenCanvas.width = CANVAS_W;
    this.offscreenCanvas.height = CANVAS_H;
    this.canvasTex = new THREE.CanvasTexture(this.offscreenCanvas);
    this.canvasTex.colorSpace = THREE.SRGBColorSpace;

    if (!GlassPanel.sharedContentGeo) {
      GlassPanel.sharedContentGeo = new THREE.PlaneGeometry(PANEL_W - 0.10, PANEL_H - 0.10);
    }
    this.contentMat = new THREE.MeshBasicMaterial({
      map: this.canvasTex,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const contentMesh = new THREE.Mesh(GlassPanel.sharedContentGeo, this.contentMat);
    contentMesh.position.z = PANEL_DEPTH / 2 + 0.007;
    this.group.add(contentMesh);
  }

  // ── Public API ─────────────────────────────────────────────────────────────

  setEnvironmentMap(envMap: THREE.Texture | null): void {
    if (GlassPanel.sharedGlassMat) {
      GlassPanel.sharedGlassMat.envMap = envMap;
    }
  }

  // ── Static material controls (affect all panels) ───────────────────────────

  static getGlassParams(): { color: string; opacity: number; roughness: number; metalness: number; reflectivity: number } | null {
    const mat = GlassPanel.sharedGlassMat;
    if (!mat) return null;
    return {
      color: '#' + mat.color.getHexString(),
      opacity: mat.opacity,
      roughness: mat.roughness,
      metalness: mat.metalness,
      reflectivity: mat.reflectivity,
    };
  }

  static setGlassColor(hex: string): void {
    if (GlassPanel.sharedGlassMat) GlassPanel.sharedGlassMat.color.set(hex);
  }

  static setGlassOpacity(v: number): void {
    if (GlassPanel.sharedGlassMat) GlassPanel.sharedGlassMat.opacity = v;
  }

  static setGlassRoughness(v: number): void {
    if (GlassPanel.sharedGlassMat) GlassPanel.sharedGlassMat.roughness = v;
  }

  static setGlassMetalness(v: number): void {
    if (GlassPanel.sharedGlassMat) GlassPanel.sharedGlassMat.metalness = v;
  }

  static setGlassReflectivity(v: number): void {
    if (GlassPanel.sharedGlassMat) GlassPanel.sharedGlassMat.reflectivity = v;
  }

  updateContent(section: Section): void {
    this.renderContent(section);
  }

  dispose(): void {
    this.canvasTex.dispose();
    this.contentMat.dispose();
  }

  // ── Private helpers ────────────────────────────────────────────────────────

  /**
   * Draws the section's title, optional image and body text onto the offscreen
   * canvas and marks the CanvasTexture dirty. If an image is provided it is
   * loaded asynchronously and the texture is updated once it arrives.
   */
  private renderContent(section: Section): void {
    const c = this.offscreenCanvas;
    const ctx = c.getContext('2d')!;
    const w = c.width;
    const h = c.height;

    ctx.clearRect(0, 0, w, h);

    const accentHex = `#${section.color.toString(16).padStart(6, '0')}`;

    // ── Accent dot ────────────────────────────────────────────────────────
    ctx.save();
    ctx.fillStyle = accentHex;
    ctx.shadowColor = accentHex;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(46, 59, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // ── Title ─────────────────────────────────────────────────────────────
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px system-ui,-apple-system,sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 10;
    ctx.fillText(section.title, 70, 72);
    ctx.restore();

    // ── Divider ───────────────────────────────────────────────────────────
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(20, 116);
    ctx.lineTo(w - 20, 116);
    ctx.stroke();
    ctx.restore();

    // ── Layout: image + text ──────────────────────────────────────────────
    const hasImage = !!section.content.image;
    const imgH = 190;
    const imgTop = 128;
    const textTop = hasImage ? imgTop + imgH + 14 : 130;

    const drawBodyText = (yStart: number) => {
      ctx.save();
      ctx.fillStyle = 'rgba(228,242,255,0.92)';
      ctx.font = '24px system-ui,-apple-system,sans-serif';
      ctx.shadowColor = 'rgba(0,0,0,0.35)';
      ctx.shadowBlur = 5;
      let y = yStart + 24;
      for (const line of wrapText(ctx, section.content.text, w - 52)) {
        ctx.fillText(line, 26, y);
        y += 30;
        if (y > h - 16) break;
      }
      ctx.restore();
    };

    if (!hasImage) {
      drawBodyText(textTop);
    }

    if (section.content.image) {
      const img = new Image();
      img.onload = () => {
        // Image frame
        ctx.save();
        drawRRect(ctx, 20, imgTop, w - 40, imgH, 12);
        ctx.clip();
        ctx.drawImage(img, 20, imgTop, w - 40, imgH);
        ctx.restore();

        // Subtle image vignette
        ctx.save();
        const vignette = ctx.createLinearGradient(20, imgTop, 20, imgTop + imgH);
        vignette.addColorStop(0.75, 'rgba(0,0,0,0)');
        vignette.addColorStop(1, 'rgba(0,0,0,0.28)');
        ctx.fillStyle = vignette;
        drawRRect(ctx, 20, imgTop, w - 40, imgH, 12);
        ctx.fill();
        ctx.restore();

        drawBodyText(textTop);
        this.canvasTex.needsUpdate = true;
      };
      img.src = section.content.image;
    }

    this.canvasTex.needsUpdate = true;
  }

  // ── Static geometry / texture factories ───────────────────────────────────

  /**
   * Builds an ExtrudeGeometry from a rounded-rect Shape,
   * translated so depth is centred on z = 0.
   */
  private static extrudeRoundedRect(
    w: number, h: number, r: number, depth: number,
  ): THREE.BufferGeometry {
    const hw = w / 2;
    const hh = h / 2;
    const shape = new THREE.Shape();
    shape.moveTo(-hw + r, -hh);
    shape.lineTo(hw - r, -hh);
    shape.absarc(hw - r, -hh + r, r, -Math.PI / 2, 0, false);
    shape.lineTo(hw, hh - r);
    shape.absarc(hw - r, hh - r, r, 0, Math.PI / 2, false);
    shape.lineTo(-hw + r, hh);
    shape.absarc(-hw + r, hh - r, r, Math.PI / 2, Math.PI, false);
    shape.lineTo(-hw, -hh + r);
    shape.absarc(-hw + r, -hh + r, r, Math.PI, Math.PI * 1.5, false);

    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
    geo.translate(0, 0, -depth / 2);
    return geo;
  }
}

// ─── Canvas helpers ────────────────────────────────────────────────────────

function drawRRect(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number, r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const paragraph of paragraphs) {
    const words = paragraph.split(' ');
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    // If the paragraph was empty (e.g. double \n), add an empty line
    else if (paragraphs.length > 1) lines.push('');
  }
  return lines;
}
