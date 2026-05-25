import * as THREE from 'three';
import { Updatable } from '../types';

export class Qubit implements Updatable {
    readonly group: THREE.Group;
    private innerGroup: THREE.Group;
    private sphere: THREE.Mesh;
    private material: THREE.ShaderMaterial;
    private lines: THREE.Group;

    constructor(scale: number = 1) {
        this.group = new THREE.Group();
        this.group.name = 'Qubit';
        this.group.scale.setScalar(scale);

        this.innerGroup = new THREE.Group();
        this.group.add(this.innerGroup);

        // 1. Create the sphere with custom shader
        const geometry = new THREE.SphereGeometry(1, 64, 64);

        this.material = new THREE.ShaderMaterial({
            uniforms: {
                uTime: { value: 0 },
                uColorBlue: { value: new THREE.Color(0x0077ff) },
                uColorRed: { value: new THREE.Color(0xff4444) }
            },
            vertexShader: `
                varying vec2 vUv;
                varying vec3 vNormal;
                varying vec3 vPosition;

                void main() {
                    vUv = uv;
                    vNormal = normalize(normalMatrix * normal);
                    vPosition = position;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: `
                uniform float uTime;
                uniform vec3 uColorBlue;
                uniform vec3 uColorRed;
                
                varying vec2 vUv;
                varying vec3 vNormal;
                varying vec3 vPosition;

                void main() {
                    // Create a more dynamic moving gradient
                    float time = uTime * 0.5;
                    
                    // Base gradient from bottom to top
                    float baseGradient = vUv.y;
                    
                    // Add some moving "waves" of color
                    float wave1 = sin(vPosition.y * 2.0 - time * 1.5) * 0.5 + 0.5;
                    float wave2 = sin(vPosition.x * 1.5 + vPosition.z * 1.5 + time) * 0.5 + 0.5;
                    
                    float mixFactor = mix(baseGradient, wave1, 0.3);
                    mixFactor = mix(mixFactor, wave2, 0.2);
                    
                    // Oscillation of the whole gradient
                    mixFactor = clamp(mixFactor + sin(time * 0.8) * 0.1, 0.0, 1.0);
                    
                    vec3 color = mix(uColorBlue, uColorRed, mixFactor);
                    
                    // Rim light / Fresnel effect for a "glowing" look
                    float fresnel = pow(1.0 - max(0.0, dot(vNormal, vec3(0.0, 0.0, 1.0))), 3.0);
                    color += fresnel * 0.5 * mix(uColorBlue, uColorRed, 0.5);
                    
                    // Add some "inner glow"
                    float innerGlow = pow(max(0.0, dot(vNormal, vec3(0.0, 0.0, 1.0))), 2.0);
                    color += innerGlow * 0.1;

                    gl_FragColor = vec4(color, 1.0);
                }
            `,
            side: THREE.DoubleSide
        });

        this.sphere = new THREE.Mesh(geometry, this.material);
        this.innerGroup.add(this.sphere);

        // 2. Add latitude lines
        this.lines = new THREE.Group();
        this.innerGroup.add(this.lines);

        const lineMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 });
        const lineThickness = 0.01;
        const lineRadius = 1.01; // Slightly larger than sphere to avoid z-fighting
        const angle = 0.7;

        // Equator
        this.createLatitudeLine(0, lineRadius, lineThickness, lineMaterial);
        // Above
        this.createLatitudeLine(angle, lineRadius * Math.cos(Math.asin(angle)), lineThickness, lineMaterial);
        // Below
        this.createLatitudeLine(-angle, lineRadius * Math.cos(Math.asin(-angle)), lineThickness, lineMaterial);
    }

    private createLatitudeLine(y: number, radius: number, thickness: number, material: THREE.Material) {
        const geometry = new THREE.TorusGeometry(radius, thickness, 16, 100);
        const line = new THREE.Mesh(geometry, material);
        line.rotation.x = Math.PI / 2;
        line.position.y = y;
        this.lines.add(line);
    }

    update(delta: number, elapsed: number): void {
        this.material.uniforms.uTime.value = elapsed;

        // Optional: slow rotation for better visualization
        this.innerGroup.rotation.y += delta * 0.3;

        // Bobbing effect
        this.innerGroup.position.y = Math.sin(elapsed * 1.6) * 0.2;
    }
}
