/**
 * TRIP - Persistent Web Audio Synthesizer & Console Player
 * Spec: Zero external MP3 dependencies. Synthesizes 3 original TRIP atmospheres
 * in real time via Web Audio API with AnalyserNode feeding both the bottom bar
 * waveform canvas and the hero Mirror Interference 3D/2D scene.
 */

const TRACKS = [
    {
        id: 'vision-nocturna',
        title: 'Vision Nocturna',
        phase: 'FASE I // LA SUPERFICIE',
        bpm: 92,
        baseHz: 146.83, // D3
        scale: [0, 3, 7, 10, 14, 15],
        waveType: 'triangle',
        filterHz: 1450,
        noiseLevel: 0.015,
        defaultMode: 'refraction',
    },
    {
        id: 'espejo-de-fase',
        title: 'Espejo de Fase',
        phase: 'FASE II // LA ESTATICA',
        bpm: 118,
        baseHz: 110.0, // A2
        scale: [0, 3, 5, 6, 7, 10],
        waveType: 'sawtooth',
        filterHz: 2100,
        noiseLevel: 0.045,
        defaultMode: 'interference',
    },
    {
        id: 'onda-permanente',
        title: 'Onda Permanente',
        phase: 'FASE III // LA PROFUNDIDAD',
        bpm: 74,
        baseHz: 82.41, // E2
        scale: [0, 7, 10, 12, 15, 19],
        waveType: 'sine',
        filterHz: 880,
        noiseLevel: 0.02,
        defaultMode: 'calm',
    },
];

function semitonesToHz(baseHz, semis) {
    return baseHz * Math.pow(2, semis / 12);
}

class TripAudioEngine {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this.analyser = null;
        this.freqData = null;
        this.timeData = null;
        this.isPlaying = false;
        this.trackIndex = 0;
        this.volume = 0.65;
        this.muted = false;
        this.mode = 'refraction';
        this.stepTimer = null;
        this.stepIndex = 0;
        this.droneNodes = [];
    }

    ensureContext() {
        if (this.ctx) return true;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return false;

        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : this.volume * 0.45;

        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 256;
        this.analyser.smoothingTimeConstant = 0.82;

        this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
        this.timeData = new Uint8Array(this.analyser.fftSize);

        this.masterGain.connect(this.analyser);
        this.analyser.connect(this.ctx.destination);
        return true;
    }

    startDrone(track) {
        this.stopDrone();
        if (!this.ctx || !this.masterGain) return;

        const now = this.ctx.currentTime;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(track.filterHz * 0.55, now);
        filter.Q.value = 3.2;

        const lfo = this.ctx.createOscillator();
        const lfoGain = this.ctx.createGain();
        lfo.frequency.value = track.bpm / 240;
        lfoGain.gain.value = track.filterHz * 0.28;
        lfo.connect(lfoGain);
        lfoGain.connect(filter.frequency);
        lfo.start(now);

        const droneGain = this.ctx.createGain();
        droneGain.gain.setValueAtTime(0.001, now);
        droneGain.gain.exponentialRampToValueAtTime(0.24, now + 0.6);

        const oscA = this.ctx.createOscillator();
        const oscB = this.ctx.createOscillator();
        oscA.type = track.waveType;
        oscB.type = 'sine';
        oscA.frequency.setValueAtTime(track.baseHz, now);
        oscB.frequency.setValueAtTime(track.baseHz * 0.5015, now);

        oscA.connect(filter);
        oscB.connect(filter);
        filter.connect(droneGain);
        droneGain.connect(this.masterGain);

        oscA.start(now);
        oscB.start(now);

        this.droneNodes = [oscA, oscB, lfo, droneGain, filter, lfoGain];
    }

    stopDrone() {
        if (!this.ctx) return;
        const now = this.ctx.currentTime;
        for (const node of this.droneNodes) {
            try {
                if (typeof node.stop === 'function') node.stop(now + 0.05);
                if (typeof node.disconnect === 'function') node.disconnect();
            } catch {
                // Ignore already stopped nodes
            }
        }
        this.droneNodes = [];
    }

    triggerStep(track) {
        if (!this.ctx || !this.masterGain || !this.isPlaying) return;
        const now = this.ctx.currentTime;
        const step = this.stepIndex;
        this.stepIndex += 1;

        // Melodic crystalline note
        const semi = track.scale[(step * 2 + (step % 3)) % track.scale.length];
        const freq = semitonesToHz(track.baseHz * 2, semi);

        const osc = this.ctx.createOscillator();
        const filt = this.ctx.createBiquadFilter();
        const env = this.ctx.createGain();

        osc.type = track.waveType;
        osc.frequency.setValueAtTime(freq, now);
        osc.detune.setValueAtTime((step % 2 === 0 ? 1 : -1) * 6, now);

        filt.type = 'bandpass';
        filt.frequency.setValueAtTime(Math.min(4800, freq * 2.2), now);
        filt.Q.value = 1.8;

        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.18, now + 0.025);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

        osc.connect(filt);
        filt.connect(env);
        env.connect(this.masterGain);

        osc.start(now);
        osc.stop(now + 0.45);

        // Sub pulse on downbeats
        if (step % 4 === 0) {
            const kick = this.ctx.createOscillator();
            const kickEnv = this.ctx.createGain();
            kick.type = 'sine';
            kick.frequency.setValueAtTime(118, now);
            kick.frequency.exponentialRampToValueAtTime(38, now + 0.16);

            kickEnv.gain.setValueAtTime(0.32, now);
            kickEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

            kick.connect(kickEnv);
            kickEnv.connect(this.masterGain);
            kick.start(now);
            kick.stop(now + 0.26);
        }

        // Subtle static burst on offbeats for interference texture
        if (step % 2 === 1 && track.noiseLevel > 0) {
            const bufferLen = Math.floor(this.ctx.sampleRate * 0.06);
            const buffer = this.ctx.createBuffer(1, bufferLen, this.ctx.sampleRate);
            const data = buffer.getChannelData(0);
            for (let i = 0; i < bufferLen; i += 1) {
                data[i] = (Math.random() * 2 - 1) * (1 - i / bufferLen);
            }
            const noise = this.ctx.createBufferSource();
            noise.buffer = buffer;

            const hp = this.ctx.createBiquadFilter();
            hp.type = 'highpass';
            hp.frequency.value = 2800;

            const nGain = this.ctx.createGain();
            nGain.gain.value = track.noiseLevel;

            noise.connect(hp);
            hp.connect(nGain);
            nGain.connect(this.masterGain);
            noise.start(now);
        }
    }

    play() {
        if (!this.ensureContext()) return false;
        if (this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
        this.isPlaying = true;
        const track = TRACKS[this.trackIndex];
        this.startDrone(track);

        if (this.stepTimer) window.clearInterval(this.stepTimer);
        const stepMs = Math.round((60 / track.bpm / 2) * 1000);
        this.triggerStep(track);
        this.stepTimer = window.setInterval(() => this.triggerStep(track), stepMs);

        window.dispatchEvent(new CustomEvent('trip:playbackchange', {
            detail: { isPlaying: true, trackIndex: this.trackIndex },
        }));
        return true;
    }

    pause() {
        this.isPlaying = false;
        if (this.stepTimer) {
            window.clearInterval(this.stepTimer);
            this.stepTimer = null;
        }
        this.stopDrone();
        window.dispatchEvent(new CustomEvent('trip:playbackchange', {
            detail: { isPlaying: false, trackIndex: this.trackIndex },
        }));
    }

    toggle() {
        if (this.isPlaying) {
            this.pause();
        } else {
            this.play();
        }
    }

    selectTrack(index) {
        const nextIdx = (index + TRACKS.length) % TRACKS.length;
        this.trackIndex = nextIdx;
        this.stepIndex = 0;
        if (this.isPlaying) {
            this.play();
        }
        return TRACKS[this.trackIndex];
    }

    setVolume(val) {
        this.volume = Math.max(0, Math.min(1, Number(val) || 0));
        if (this.volume > 0 && this.muted) this.muted = false;
        if (this.masterGain && this.ctx) {
            const target = this.muted ? 0 : this.volume * 0.45;
            this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.04);
        }
    }

    toggleMute() {
        this.muted = !this.muted;
        if (this.masterGain && this.ctx) {
            const target = this.muted ? 0 : this.volume * 0.45;
            this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.04);
        }
    }

    setMode(mode) {
        this.mode = mode;
        window.dispatchEvent(new CustomEvent('trip:modechange', { detail: { mode } }));
    }

    getMetrics() {
        if (!this.analyser || !this.isPlaying || !this.freqData) {
            return { energy: 0, bass: 0, mid: 0, high: 0, isPlaying: false };
        }
        this.analyser.getByteFrequencyData(this.freqData);
        const len = this.freqData.length;
        let bassSum = 0;
        let midSum = 0;
        let highSum = 0;
        const bassEnd = Math.floor(len * 0.18);
        const midEnd = Math.floor(len * 0.55);

        for (let i = 0; i < len; i += 1) {
            const v = this.freqData[i] / 255;
            if (i < bassEnd) bassSum += v;
            else if (i < midEnd) midSum += v;
            else highSum += v;
        }
        const bass = bassSum / Math.max(1, bassEnd);
        const mid = midSum / Math.max(1, midEnd - bassEnd);
        const high = highSum / Math.max(1, len - midEnd);
        const energy = bass * 0.45 + mid * 0.35 + high * 0.2;
        return { energy, bass, mid, high, isPlaying: true };
    }

    getWaveform() {
        if (!this.analyser || !this.isPlaying || !this.timeData) return null;
        this.analyser.getByteTimeDomainData(this.timeData);
        return this.timeData;
    }
}

function bootstrapTripPlayer() {
    const bar = document.getElementById('trip-player');
    if (!bar) return;

    const engine = new TripAudioEngine();
    window.TripAudioBridge = engine;

    const btnPlay = bar.querySelector('[data-action="toggle-play"]');
    const iconPlay = bar.querySelector('.icon-play');
    const iconPause = bar.querySelector('.icon-pause');
    const btnPrev = bar.querySelector('[data-action="prev-track"]');
    const btnNext = bar.querySelector('[data-action="next-track"]');
    const titleEl = bar.querySelector('[data-role="track-title"]');
    const phaseEl = bar.querySelector('[data-role="track-phase"]');
    const statusEl = bar.querySelector('[data-role="player-status"]');
    const volumeInput = bar.querySelector('[data-role="volume"]');
    const modeButtons = Array.from(bar.querySelectorAll('[data-mode]'));
    const waveCanvas = bar.querySelector('[data-role="waveform"]');
    const heroInitBtn = document.querySelector('[data-action="initiate-sequence"]');

    const syncUI = () => {
        const track = TRACKS[engine.trackIndex];
        if (titleEl) titleEl.textContent = track.title;
        if (phaseEl) phaseEl.textContent = track.phase;
        if (statusEl) statusEl.textContent = engine.isPlaying ? 'SIGNAL LIVE' : 'STANDBY';
        bar.classList.toggle('is-playing', engine.isPlaying);

        if (btnPlay) {
            btnPlay.setAttribute('aria-pressed', engine.isPlaying ? 'true' : 'false');
            btnPlay.setAttribute('aria-label', engine.isPlaying ? 'Pausar atmosfera sonora' : 'Reproducir atmosfera sonora');
        }
        if (iconPlay) iconPlay.style.display = engine.isPlaying ? 'none' : 'block';
        if (iconPause) iconPause.style.display = engine.isPlaying ? 'block' : 'none';

        modeButtons.forEach((btn) => {
            const active = btn.dataset.mode === engine.mode;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
    };

    if (btnPlay) {
        btnPlay.addEventListener('click', () => {
            engine.toggle();
            syncUI();
        });
    }

    if (btnPrev) {
        btnPrev.addEventListener('click', () => {
            engine.selectTrack(engine.trackIndex - 1);
            syncUI();
        });
    }

    if (btnNext) {
        btnNext.addEventListener('click', () => {
            engine.selectTrack(engine.trackIndex + 1);
            syncUI();
        });
    }

    if (volumeInput) {
        volumeInput.addEventListener('input', (event) => {
            engine.setVolume(event.target.value);
        });
    }

    modeButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
            const nextMode = btn.dataset.mode;
            if (nextMode) {
                engine.setMode(nextMode);
                syncUI();
            }
        });
    });

    if (heroInitBtn) {
        heroInitBtn.addEventListener('click', () => {
            if (!engine.isPlaying) {
                engine.play();
                syncUI();
            }
        });
    }

    // Live waveform canvas loop
    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (waveCanvas) {
        const ctx = waveCanvas.getContext('2d');
        let idlePhase = 0;

        const drawWave = () => {
            if (!ctx) return;
            const w = waveCanvas.width;
            const h = waveCanvas.height;
            ctx.clearRect(0, 0, w, h);

            // Baseline grid
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(0, h / 2);
            ctx.lineTo(w, h / 2);
            ctx.stroke();

            const samples = engine.getWaveform();
            ctx.beginPath();
            ctx.lineWidth = 1.6;
            ctx.strokeStyle = engine.mode === 'interference'
                ? '#E02475'
                : engine.mode === 'calm'
                    ? '#38BDF8'
                    : '#00F0FF';

            if (samples && engine.isPlaying) {
                const slice = w / samples.length;
                for (let i = 0; i < samples.length; i += 1) {
                    const v = (samples[i] - 128) / 128;
                    const y = h / 2 + v * (h * 0.42);
                    const x = i * slice;
                    if (i === 0) ctx.moveTo(x, y);
                    else ctx.lineTo(x, y);
                }
            } else {
                idlePhase += reducedMotion ? 0 : 0.04;
                for (let x = 0; x <= w; x += 4) {
                    const y = h / 2 + Math.sin(x * 0.05 + idlePhase) * 2.2;
                    if (x === 0) ctx.moveTo(x, y);
                    else ctx.lineTo(x, y);
                }
            }
            ctx.stroke();

            if (!reducedMotion) {
                window.requestAnimationFrame(drawWave);
            }
        };

        drawWave();
        if (reducedMotion) {
            window.addEventListener('trip:playbackchange', drawWave);
            window.addEventListener('trip:modechange', drawWave);
        }
    }

    syncUI();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrapTripPlayer, { once: true });
} else {
    bootstrapTripPlayer();
}
