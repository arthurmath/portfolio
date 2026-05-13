import * as THREE from 'three';
import { Updatable } from '../types';

/**
 * Jake character builder and manager.
 * Adapted from JavaScript to TypeScript.
 */
export class Jake implements Updatable {
    readonly group: THREE.Group;
    private innerGroup: THREE.Group;

    constructor() {
        this.group = new THREE.Group();
        this.group.name = 'Jake';

        const parts = this.buildJake();
        this.group.add(parts.innerGroup);
        this.innerGroup = parts.innerGroup;
    }

    /**
     * Update method for animations.
     */
    update(_delta: number, _elapsed: number): void {
        // Idle animation: slight bobbing
        const bob = Math.sin(_elapsed * 2) * 0.05;
        this.innerGroup.position.y = bob;
    }

    private createBox(w: number, h: number, d: number, color: number, options: {
        roughness?: number;
        metalness?: number;
        emissive?: number;
        emissiveIntensity?: number;
        receiveShadow?: boolean;
    } = {}) {
        const mesh = new THREE.Mesh(
            new THREE.BoxGeometry(w, h, d),
            new THREE.MeshStandardMaterial({
                color,
                roughness: options.roughness ?? 0.7,
                metalness: options.metalness ?? 0,
                emissive: options.emissive ?? 0,
                emissiveIntensity: options.emissiveIntensity ?? 0
            })
        );
        mesh.castShadow = true;
        mesh.receiveShadow = !!options.receiveShadow;
        return mesh;
    }

    private addArm(group: THREE.Group, xPos: number, sleeveCol: number) {
        const ag = new THREE.Group();
        ag.position.set(xPos, 1.05, 0);
        const up = this.createBox(0.18, 0.32, 0.18, sleeveCol);
        up.position.set(0, -0.16, 0);
        ag.add(up);
        const lw = this.createBox(0.16, 0.26, 0.16, sleeveCol);
        lw.position.set(0, -0.40, 0);
        ag.add(lw);
        group.add(ag);
        return ag;
    }

    private addLeg(group: THREE.Group, xPos: number, pantsCol: number) {
        const lg = new THREE.Group();
        lg.position.set(xPos, 0.60, -0.1);
        const m = this.createBox(0.23, 0.65, 0.24, pantsCol);
        m.position.set(0, -0.14, 0.1);
        lg.add(m);
        group.add(lg);
        return lg;
    }

    private addShoe(group: THREE.Group, xPos: number, baseCol: number, accentCol: number | null, soleCol?: number) {
        const sg = new THREE.Group();
        const base = this.createBox(0.25, 0.12, 0.34, baseCol);
        sg.add(base);
        if (accentCol !== null) {
            const s = this.createBox(0.27, 0.05, 0.35, accentCol);
            s.position.y = 0.035;
            sg.add(s);
        }
        const sl = this.createBox(0.26, 0.04, 0.35, soleCol || 0x222222);
        sl.position.y = -0.08;
        sg.add(sl);
        sg.position.set(xPos, 0.07, 0.15);
        group.add(sg);
        return sg;
    }

    private buildJake() {
        const innerGroup = new THREE.Group();
        innerGroup.rotation.y = Math.PI; // Face away from camera
        const SCALE = 0.95;

        const SK = 0xdfbb9d; // Beige skin color
        const HO = 0xffffff; // Hoodie (white)
        const VS = 0x1a3a6a; // Vest (blue)
        const SH = 0xcc2222; // Shirt / Cap details (red)
        const JN = 0x1a3a6a; // Jeans / Pants (blue)

        const torso = this.createBox(0.56 * SCALE, 0.62 * SCALE, 0.36 * SCALE, VS);
        torso.position.set(0, 0.87 * SCALE, 0);
        innerGroup.add(torso);

        const vf = this.createBox(0.50 * SCALE, 0.55 * SCALE, 0.06 * SCALE, VS);
        vf.position.set(0, 0.90 * SCALE, 0.19 * SCALE);
        innerGroup.add(vf);

        const vl = this.createBox(0.07 * SCALE, 0.55 * SCALE, 0.32 * SCALE, VS);
        vl.position.set(-0.2 * SCALE, 0.90 * SCALE, 0);
        innerGroup.add(vl);

        const vr = this.createBox(0.07 * SCALE, 0.55 * SCALE, 0.32 * SCALE, VS);
        vr.position.set(0.2 * SCALE, 0.90 * SCALE, 0);
        innerGroup.add(vr);

        // White Hoodie/Cap Base - Adjusted to go from top of head to top of torso
        const hatBase = this.createBox(0.46 * SCALE, 0.58 * SCALE, 0.44 * SCALE, HO);
        hatBase.position.set(0, 1.47 * SCALE, -0.04 * SCALE);
        innerGroup.add(hatBase);

        const nk = this.createBox(0.19 * SCALE, 0.14 * SCALE, 0.20 * SCALE, SK);
        nk.position.set(0, 1.21 * SCALE, 0);
        innerGroup.add(nk);

        const head = this.createBox(0.42 * SCALE, 0.38 * SCALE, 0.40 * SCALE, SK);
        head.position.set(0, 1.44 * SCALE, 0);
        innerGroup.add(head);

        // Face panel (skin color) - moved further forward to avoid Z-fighting with hoodie
        const face = this.createBox(0.38 * SCALE, 0.32 * SCALE, 0.05 * SCALE, SK);
        face.position.set(0, 1.40 * SCALE, 0.21 * SCALE);
        innerGroup.add(face);

        const capFront = this.createBox(0.45 * SCALE, 0.18 * SCALE, 0.10 * SCALE, SH);
        capFront.position.set(0, 1.66 * SCALE, 0.18 * SCALE);
        innerGroup.add(capFront);

        const brim = this.createBox(0.45 * SCALE, 0.06 * SCALE, 0.34 * SCALE, SH);
        brim.position.set(0, 1.55 * SCALE, 0.34 * SCALE);
        innerGroup.add(brim);

        const laG = this.addArm(innerGroup, -0.37 * SCALE, HO);
        const raG = this.addArm(innerGroup, 0.37 * SCALE, HO);
        laG.position.y = 1.18 * SCALE;
        raG.position.y = 1.18 * SCALE;
        const llG = this.addLeg(innerGroup, -0.14 * SCALE, JN);
        const rlG = this.addLeg(innerGroup, 0.14 * SCALE, JN);
        const lShoeG = this.addShoe(llG, 0, 0x228822, null, 0x222222);
        const rShoeG = this.addShoe(rlG, 0, 0x228822, null, 0x222222);
        lShoeG.position.set(0, -0.475 * SCALE, 0.05 * SCALE + 0.1);
        rShoeG.position.set(0, -0.475 * SCALE, 0.05 * SCALE + 0.1);

        return { innerGroup, torso, laG, raG, llG, rlG, lShoeG, rShoeG };
    }
}
