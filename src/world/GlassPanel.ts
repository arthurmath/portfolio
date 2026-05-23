import * as THREE from 'three';
import gsap from 'gsap';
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

  /**
   * Raycaster-visible mesh for the close button (×).
   * userData.sectionId = '__panel_close__'
   */
  readonly closeTarget: THREE.Object3D;

  /**
   * Large invisible plane that swallows any click outside the close button
   * while the panel is open.
   * userData.sectionId = '__panel_backdrop__'
   */
  readonly backdropTarget: THREE.Object3D;

  private readonly glassMesh: THREE.Mesh;
  private readonly canvasTex: THREE.CanvasTexture;
  private readonly offscreenCanvas: HTMLCanvasElement;

  private isOpen = false;
  onClose: (() => void) | null = null;

  constructor(scene: THREE.Scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);

    // ── Glass pane ─────────────────────────────────────────────────────────
    const glassGeo = GlassPanel.extrudeRoundedRect(PANEL_W, PANEL_H, PANEL_RADIUS, PANEL_DEPTH);
    const glassMat = new THREE.MeshPhysicalMaterial({
      transmission: 0.88,
      roughness: 0.12,
      thickness: 0.25,
      ior: 1.48,
      transparent: true,
      opacity: 0.80,
      color: 0x9ab8cc,
      side: THREE.FrontSide,
    });
    this.glassMesh = new THREE.Mesh(glassGeo, glassMat);
    this.group.add(this.glassMesh);

    // ── Rim / edge glow ────────────────────────────────────────────────────
    const rimGeo = GlassPanel.extrudeRoundedRect(
      PANEL_W + 0.018, PANEL_H + 0.018, PANEL_RADIUS + 0.009, 0.008,
    );
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0xaad4f0),
      emissiveIntensity: 0.6,
      transparent: true,
      opacity: 0.28,
      roughness: 0.05,
      side: THREE.FrontSide,
    });
    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    rimMesh.position.z = -0.003;
    this.group.add(rimMesh);

    // ── Canvas content layer ───────────────────────────────────────────────
    this.offscreenCanvas = document.createElement('canvas');
    this.offscreenCanvas.width = CANVAS_W;
    this.offscreenCanvas.height = CANVAS_H;
    this.canvasTex = new THREE.CanvasTexture(this.offscreenCanvas);
    this.canvasTex.colorSpace = THREE.SRGBColorSpace;

    const contentGeo = new THREE.PlaneGeometry(PANEL_W - 0.10, PANEL_H - 0.10);
    const contentMat = new THREE.MeshBasicMaterial({
      map: this.canvasTex,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const contentMesh = new THREE.Mesh(contentGeo, contentMat);
    contentMesh.position.z = PANEL_DEPTH / 2 + 0.007;
    this.group.add(contentMesh);

    // ── Close button ───────────────────────────────────────────────────────
    const closeTex = GlassPanel.makeCloseTex();
    const closeGeo = new THREE.CircleGeometry(0.115, 32);
    const closeMat = new THREE.MeshBasicMaterial({
      map: closeTex,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const closeBtn = new THREE.Mesh(closeGeo, closeMat);
    closeBtn.position.set(
      PANEL_W / 2 - 0.16,
      PANEL_H / 2 - 0.16,
      PANEL_DEPTH / 2 + 0.012,
    );
    closeBtn.userData.sectionId = '__panel_close__';
    this.group.add(closeBtn);
    this.closeTarget = closeBtn;

    // ── Backdrop (click swallower) ─────────────────────────────────────────
    const backdropGeo = new THREE.PlaneGeometry(40, 40);
    const backdropMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const backdrop = new THREE.Mesh(backdropGeo, backdropMat);
    backdrop.position.z = -0.12;
    backdrop.userData.sectionId = '__panel_backdrop__';
    this.group.add(backdrop);
    this.backdropTarget = backdrop;

    window.addEventListener('keydown', this.onKeyDown);
  }

  // ── Public API ─────────────────────────────────────────────────────────────

  setEnvironmentMap(envMap: THREE.Texture | null): void {
    (this.glassMesh.material as THREE.MeshPhysicalMaterial).envMap = envMap;
  }

  open(section: Section, camera: THREE.PerspectiveCamera): void {
    this.renderContent(section);
    this.snapToCamera(camera);

    this.group.visible = true;
    this.group.scale.setScalar(0.01);

    gsap.killTweensOf(this.group.scale);
    gsap.to(this.group.scale, {
      x: 1, y: 1, z: 1,
      duration: 0.48,
      ease: 'back.out(1.7)',
    });

    this.isOpen = true;
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;

    gsap.killTweensOf(this.group.scale);
    gsap.to(this.group.scale, {
      x: 0.01, y: 0.01, z: 0.01,
      duration: 0.28,
      ease: 'back.in(1.5)',
      onComplete: () => { this.group.visible = false; },
    });

    this.onClose?.();
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    this.canvasTex.dispose();
    this.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      const mat = mesh.material as THREE.Material | THREE.Material[];
      (Array.isArray(mat) ? mat : [mat]).forEach((m) => {
        const pm = m as THREE.MeshBasicMaterial;
        pm.map?.dispose();
        m.dispose();
      });
    });
  }

  // ── Private helpers ────────────────────────────────────────────────────────

  /** Align the panel group so it faces the camera, PANEL_DISTANCE units ahead. */
  private snapToCamera(camera: THREE.PerspectiveCamera): void {
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    this.group.position
      .copy(camera.position)
      .addScaledVector(forward, PANEL_DISTANCE);
    this.group.quaternion.copy(camera.quaternion);
  }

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
      ctx.font = '21px system-ui,-apple-system,sans-serif';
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

  /** Small canvas texture for the × close button. */
  private static makeCloseTex(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;

    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.beginPath();
    ctx.arc(32, 32, 28, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(32, 32, 28, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(20, 20); ctx.lineTo(44, 44);
    ctx.moveTo(44, 20); ctx.lineTo(20, 44);
    ctx.stroke();

    return new THREE.CanvasTexture(c);
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && this.isOpen) this.close();
  };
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
  const words = text.split(' ');
  const lines: string[] = [];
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
  return lines;
}
