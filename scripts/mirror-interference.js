/**
 * TRIP - Mirror Interference 3D / Canvas 2D Fallback Engine
 * Spec: Interactive crystalline/mirror fractal hero canvas reactive to pointer,
 * visual mode (refraction | interference | calm), and live Web Audio amplitude.
 * Loads Three.js ESM dynamically with automatic Canvas 2D fallback and reduced-motion support.
 */

const THREE_CDN_URL = 'https://esm.sh/three@0.170.0';

const PALETTE = {
    void: '#080711',
    deepBlue: '#1F1659',
    aqua: '#00F0FF',
    magenta: '#E02475',
    purple: '#9B44F2',
    sky: '#38BDF8',
    mineral: '#ECEEF6',
};

const MODE_CONFIG = {
    refraction: {
        rotSpeed: 0.35,
        shardSpread: 1.0,
        glitchIntensity: 0.25,
        primaryHex: 0x00f0ff,
        secondaryHex: 0x38bdf8,
        accentHex: 0x9b44f2,
        primaryCss: PALETTE.aqua,
        secondaryCss: PALETTE.sky,
        accentCss: PALETTE.purple,
    },
    interference: {
        rotSpeed: 0.78,
        shardSpread: 1.38,
        glitchIntensity: 0.85,
        primaryHex: 0xe02475,
        secondaryHex: 0x9b44f2,
        accentHex: 0x00f0ff,
        primaryCss: PALETTE.magenta,
        secondaryCss: PALETTE.purple,
        accentCss: PALETTE.aqua,
    },
    calm: {
        rotSpeed: 0.14,
        shardSpread: 0.78,
        glitchIntensity: 0.08,
        primaryHex: 0x38bdf8,
        secondaryHex: 0x1f1659,
        accentHex: 0x00f0ff,
        primaryCss: PALETTE.sky,
        secondaryCss: PALETTE.deepBlue,
        accentCss: PALETTE.aqua,
    },
};

function getAudioMetrics() {
    const bridge = window.TripAudioBridge;
    if (bridge && typeof bridge.getMetrics === 'function') {
        return bridge.getMetrics();
    }
    return { energy: 0, bass: 0, mid: 0, high: 0, isPlaying: false };
}

function getCurrentMode() {
    const bridge = window.TripAudioBridge;
    const mode = bridge && bridge.mode ? bridge.mode : 'refraction';
    return MODE_CONFIG[mode] ? mode : 'refraction';
}

function hasWebGLSupport() {
    try {
        const probe = document.createElement('canvas');
        return Boolean(
            window.WebGLRenderingContext &&
            (probe.getContext('webgl2') || probe.getContext('webgl') || probe.getContext('experimental-webgl'))
        );
    } catch {
        return false;
    }
}

async function loadThreeWithTimeout(timeoutMs = 3500) {
    const importPromise = import(THREE_CDN_URL);
    const timeoutPromise = new Promise((_, reject) => {
        window.setTimeout(() => reject(new Error('Three.js CDN timeout')), timeoutMs);
    });
    return Promise.race([importPromise, timeoutPromise]);
}

function initCanvas2DFallback(container, state, reducedMotion) {
    container.innerHTML = '';
    const canvas = document.createElement('canvas');
    canvas.className = 'mirror-canvas mirror-canvas--2d';
    canvas.setAttribute('aria-hidden', 'true');
    container.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 1;
    let height = 1;

    const resize = () => {
        const rect = container.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        width = Math.max(1, Math.floor(rect.width));
        height = Math.max(1, Math.floor(rect.height));
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });

    let time = 0;

    const drawCrystalPolygon = (cx, cy, radius, sides, rotation, strokeStyle, lineWidth, fillStyle) => {
        ctx.beginPath();
        for (let i = 0; i <= sides; i += 1) {
            const angle = rotation + (i / sides) * Math.PI * 2;
            const px = cx + Math.cos(angle) * radius;
            const py = cy + Math.sin(angle) * radius;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
        if (fillStyle) {
            ctx.fillStyle = fillStyle;
            ctx.fill();
        }
        ctx.strokeStyle = strokeStyle;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
    };

    const renderFrame = (dt) => {
        const modeKey = getCurrentMode();
        const cfg = MODE_CONFIG[modeKey];
        const audio = getAudioMetrics();
        const energy = audio.energy || 0;
        const bass = audio.bass || 0;
        const high = audio.high || 0;

        if (!reducedMotion) {
            time += dt * (cfg.rotSpeed + energy * 0.8);
        }

        // Background void + deep radial aura
        ctx.fillStyle = PALETTE.void;
        ctx.fillRect(0, 0, width, height);

        const cx = width * 0.5 + state.smoothX * width * 0.06;
        const cy = height * 0.48 + state.smoothY * height * 0.05;
        const baseRadius = Math.min(width, height) * (0.24 + bass * 0.07);

        const aura = ctx.createRadialGradient(cx, cy, baseRadius * 0.1, cx, cy, baseRadius * 2.4);
        aura.addColorStop(0, modeKey === 'interference' ? 'rgba(224, 36, 117, 0.24)' : 'rgba(31, 22, 89, 0.62)');
        aura.addColorStop(0.5, 'rgba(155, 68, 242, 0.14)');
        aura.addColorStop(1, 'rgba(8, 7, 17, 0)');
        ctx.fillStyle = aura;
        ctx.fillRect(0, 0, width, height);

        // Interference wave rings
        const ringCount = 6;
        for (let i = 0; i < ringCount; i += 1) {
            const phase = ((time * 0.35 + i / ringCount) % 1);
            const r = baseRadius * (0.45 + phase * 2.15 * cfg.shardSpread);
            const alpha = (1 - phase) * (0.22 + energy * 0.32);
            ctx.beginPath();
            ctx.ellipse(
                cx + Math.sin(time + i) * 10 * cfg.glitchIntensity,
                cy + Math.cos(time * 0.8 + i) * 8 * cfg.glitchIntensity,
                r,
                r * (0.64 + Math.sin(time * 0.5 + i) * 0.12),
                time * 0.15 + i * 0.4,
                0,
                Math.PI * 2
            );
            ctx.strokeStyle = i % 2 === 0
                ? `rgba(0, 240, 255, ${alpha.toFixed(3)})`
                : `rgba(224, 36, 117, ${(alpha * 0.85).toFixed(3)})`;
            ctx.lineWidth = 1 + high * 1.4;
            ctx.stroke();
        }

        // Recursive crystalline mirror planes
        const layers = 5;
        for (let l = 0; l < layers; l += 1) {
            const ratio = 1 - l * 0.16;
            const r = baseRadius * ratio * (1 + bass * 0.18);
            const rot = time * (l % 2 === 0 ? 0.55 : -0.42) + l * 0.48 + state.smoothX * 0.5;
            const sides = l % 2 === 0 ? 6 : 8;
            const stroke = l === 0 ? cfg.primaryCss : l % 2 === 0 ? cfg.secondaryCss : cfg.accentCss;
            const fill = l === 0 ? 'rgba(11, 13, 23, 0.32)' : 'rgba(56, 189, 248, 0.03)';
            drawCrystalPolygon(cx, cy, r, sides, rot, stroke, l === 0 ? 1.6 : 1, fill);
        }

        // Orbiting fractured mirror shards
        const shardCount = 12;
        for (let s = 0; s < shardCount; s += 1) {
            const angle = (s / shardCount) * Math.PI * 2 + time * 0.25 * (s % 2 === 0 ? 1 : -1);
            const dist = baseRadius * (1.15 + (s % 3) * 0.32) * cfg.shardSpread + energy * 36;
            const sx = cx + Math.cos(angle) * dist;
            const sy = cy + Math.sin(angle) * dist * 0.72;
            const size = 10 + (s % 4) * 7 + bass * 10;

            ctx.save();
            ctx.translate(sx, sy);
            ctx.rotate(angle + time * 0.6);
            ctx.beginPath();
            ctx.moveTo(0, -size);
            ctx.lineTo(size * 0.58, 0);
            ctx.lineTo(0, size * 0.85);
            ctx.lineTo(-size * 0.58, 0);
            ctx.closePath();
            ctx.fillStyle = s % 3 === 0 ? 'rgba(0, 240, 255, 0.12)' : 'rgba(155, 68, 242, 0.10)';
            ctx.fill();
            ctx.strokeStyle = s % 3 === 0 ? PALETTE.aqua : s % 3 === 1 ? PALETTE.magenta : PALETTE.sky;
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.restore();
        }

        // Chromatic interference scanlines in interference mode or audio peaks
        const scanStrength = cfg.glitchIntensity * (0.25 + energy * 0.85);
        if (scanStrength > 0.22) {
            const lines = 4;
            for (let k = 0; k < lines; k += 1) {
                const y = ((time * 90 + k * (height / lines)) % height);
                ctx.fillStyle = k % 2 === 0
                    ? `rgba(0, 240, 255, ${(0.08 * scanStrength).toFixed(3)})`
                    : `rgba(224, 36, 117, ${(0.08 * scanStrength).toFixed(3)})`;
                ctx.fillRect(0, y, width, 1.5);
            }
        }
    };

    if (reducedMotion) {
        renderFrame(0);
        window.addEventListener('trip:modechange', () => renderFrame(0));
        return;
    }

    let lastTs = performance.now();
    const tick = (ts) => {
        const dt = Math.min(0.05, (ts - lastTs) / 1000);
        lastTs = ts;
        state.smoothX += (state.pointerX - state.smoothX) * 0.06;
        state.smoothY += (state.pointerY - state.smoothY) * 0.06;
        renderFrame(dt);
        window.requestAnimationFrame(tick);
    };
    window.requestAnimationFrame(tick);
}

function initThreeScene(THREE, container, state, reducedMotion) {
    container.innerHTML = '';

    const renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.domElement.className = 'mirror-canvas mirror-canvas--webgl';
    renderer.domElement.setAttribute('aria-hidden', 'true');
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x080711, 0.09);

    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    camera.position.set(0, 0, 7.2);

    const resize = () => {
        const rect = container.getBoundingClientRect();
        const w = Math.max(1, Math.floor(rect.width));
        const h = Math.max(1, Math.floor(rect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });

    // Lighting
    const ambient = new THREE.AmbientLight(0x1f1659, 1.8);
    scene.add(ambient);

    const keyLight = new THREE.PointLight(0x00f0ff, 26, 25);
    keyLight.position.set(4, 3, 5);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(0xe02475, 22, 25);
    rimLight.position.set(-4.5, -2.5, 4);
    scene.add(rimLight);

    const topLight = new THREE.PointLight(0x9b44f2, 18, 20);
    topLight.position.set(0, 5, -2);
    scene.add(topLight);

    // Root cluster
    const root = new THREE.Group();
    scene.add(root);

    // Core crystalline mirror polyhedron
    const coreGeo = new THREE.IcosahedronGeometry(1.45, 1);
    const coreMat = new THREE.MeshStandardMaterial({
        color: 0x0b0d17,
        emissive: 0x1f1659,
        emissiveIntensity: 0.65,
        metalness: 0.92,
        roughness: 0.14,
        flatShading: true,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    root.add(coreMesh);

    // Wireframe interference lattice
    const wireGeo = new THREE.IcosahedronGeometry(1.88, 2);
    const wireMat = new THREE.MeshBasicMaterial({
        color: 0x00f0ff,
        wireframe: true,
        transparent: true,
        opacity: 0.28,
    });
    const wireMesh = new THREE.Mesh(wireGeo, wireMat);
    root.add(wireMesh);

    // Dual interference rings
    const ringGeo = new THREE.TorusGeometry(2.75, 0.015, 12, 96);
    const ringMatA = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.45,
    });
    const ringA = new THREE.Mesh(ringGeo, ringMatA);
    ringA.rotation.x = Math.PI * 0.38;
    root.add(ringA);

    const ringMatB = new THREE.MeshBasicMaterial({
        color: 0xe02475,
        transparent: true,
        opacity: 0.35,
    });
    const ringB = new THREE.Mesh(ringGeo, ringMatB);
    ringB.scale.setScalar(1.18);
    ringB.rotation.y = Math.PI * 0.34;
    root.add(ringB);

    // Orbiting fractured mirror shards
    const shardGroup = new THREE.Group();
    root.add(shardGroup);
    const shardGeo = new THREE.OctahedronGeometry(0.24, 0);
    const shards = [];
    for (let i = 0; i < 24; i += 1) {
        const mat = new THREE.MeshStandardMaterial({
            color: i % 3 === 0 ? 0x00f0ff : i % 3 === 1 ? 0x9b44f2 : 0xe02475,
            emissive: i % 2 === 0 ? 0x00f0ff : 0xe02475,
            emissiveIntensity: 0.35,
            metalness: 0.88,
            roughness: 0.16,
            flatShading: true,
        });
        const mesh = new THREE.Mesh(shardGeo, mat);
        const radius = 2.5 + (i % 5) * 0.42;
        const theta = (i / 24) * Math.PI * 2;
        const phi = ((i % 6) - 2.5) * 0.42;
        mesh.scale.set(0.6 + (i % 3) * 0.4, 1.5 + (i % 2) * 0.6, 0.25);
        shardGroup.add(mesh);
        shards.push({ mesh, radius, theta, phi, speed: 0.2 + (i % 4) * 0.12 });
    }

    // Star / static particles
    const particleCount = 260;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i += 1) {
        positions[i * 3] = (Math.random() - 0.5) * 18;
        positions[i * 3 + 1] = (Math.random() - 0.5) * 12;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 12;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const particleMat = new THREE.PointsMaterial({
        color: 0xeceef6,
        size: 0.045,
        transparent: true,
        opacity: 0.55,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    const applyMode = () => {
        const cfg = MODE_CONFIG[getCurrentMode()];
        wireMat.color.setHex(cfg.primaryHex);
        ringMatA.color.setHex(cfg.secondaryHex);
        ringMatB.color.setHex(cfg.accentHex);
        keyLight.color.setHex(cfg.primaryHex);
        rimLight.color.setHex(cfg.secondaryHex);
    };
    applyMode();
    window.addEventListener('trip:modechange', applyMode);

    let elapsed = 0;
    const renderFrame = (dt) => {
        const cfg = MODE_CONFIG[getCurrentMode()];
        const audio = getAudioMetrics();
        const energy = audio.energy || 0;
        const bass = audio.bass || 0;
        const mid = audio.mid || 0;
        const high = audio.high || 0;

        if (!reducedMotion) {
            elapsed += dt * (cfg.rotSpeed + energy * 0.9);
        }

        state.smoothX += (state.pointerX - state.smoothX) * 0.06;
        state.smoothY += (state.pointerY - state.smoothY) * 0.06;

        root.rotation.y = elapsed * 0.45 + state.smoothX * 0.55;
        root.rotation.x = Math.sin(elapsed * 0.3) * 0.18 + state.smoothY * 0.38;

        const pulseScale = 1 + bass * 0.24;
        coreMesh.scale.setScalar(pulseScale);
        coreMesh.rotation.z = -elapsed * 0.3;

        wireMesh.scale.setScalar(1 + mid * 0.28 + Math.sin(elapsed * 1.4) * 0.04);
        wireMesh.rotation.y = -elapsed * 0.6;
        wireMat.opacity = 0.22 + high * 0.42;

        ringA.rotation.z = elapsed * 0.5;
        ringA.scale.setScalar(1 + bass * 0.14);
        ringB.rotation.x = -elapsed * 0.42;
        ringB.scale.setScalar(1.16 + mid * 0.18);

        for (let i = 0; i < shards.length; i += 1) {
            const s = shards[i];
            const angle = s.theta + elapsed * s.speed;
            const r = s.radius * cfg.shardSpread + energy * 0.65;
            s.mesh.position.set(
                Math.cos(angle) * r,
                Math.sin(s.phi + elapsed * 0.35) * 1.8,
                Math.sin(angle) * r * 0.85
            );
            s.mesh.rotation.x = angle * 1.4;
            s.mesh.rotation.y = elapsed * 0.9;
        }

        particles.rotation.y = elapsed * 0.04;
        camera.position.x = state.smoothX * 0.6;
        camera.position.y = -state.smoothY * 0.4;
        camera.lookAt(0, 0, 0);

        renderer.render(scene, camera);
    };

    if (reducedMotion) {
        renderFrame(0);
        window.addEventListener('trip:modechange', () => renderFrame(0));
        return;
    }

    let lastTs = performance.now();
    const tick = (ts) => {
        const dt = Math.min(0.05, (ts - lastTs) / 1000);
        lastTs = ts;
        renderFrame(dt);
        window.requestAnimationFrame(tick);
    };
    window.requestAnimationFrame(tick);
}

async function bootstrapMirrorInterference() {
    const container = document.getElementById('mirror-stage');
    if (!container) return;

    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const state = {
        pointerX: 0,
        pointerY: 0,
        smoothX: 0,
        smoothY: 0,
    };

    window.addEventListener('pointermove', (event) => {
        const nx = (event.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
        const ny = (event.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
        state.pointerX = Math.max(-1, Math.min(1, nx));
        state.pointerY = Math.max(-1, Math.min(1, ny));
    }, { passive: true });

    if (hasWebGLSupport()) {
        try {
            const THREE = await loadThreeWithTimeout(3500);
            initThreeScene(THREE, container, state, reducedMotion);
            container.dataset.engine = 'webgl-three';
            return;
        } catch {
            // Fallback seamlessly to Canvas 2D fractal interference
        }
    }

    initCanvas2DFallback(container, state, reducedMotion);
    container.dataset.engine = 'canvas-2d';
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrapMirrorInterference, { once: true });
} else {
    bootstrapMirrorInterference();
}
