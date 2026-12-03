/* ============================================================================
 * Audio & Particle Effects Engine
 * - Separate toggles for Background Music (BGM) and Sound Effects (SFX)
 * - Never auto-plays BGM until the user explicitly enables or interacts
 * ============================================================================ */

const AudioEngine = {
    ctx: null,
    sfxEnabled: true,
    bgmEnabled: false,
    bgmTimer: null,
    bgmStep: 0,

    initContext() {
        if (!this.ctx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (AC) this.ctx = new AC();
        }
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
    },

    setPreferences({ sfxEnabled, bgmEnabled }) {
        if (typeof sfxEnabled === 'boolean') this.sfxEnabled = sfxEnabled;
        if (typeof bgmEnabled === 'boolean') {
            this.bgmEnabled = bgmEnabled;
            if (!this.bgmEnabled) this.stopBGM();
        }
    },

    playSFX(type, comboCount = 1) {
        if (!this.sfxEnabled) return;
        try {
            this.initContext();
            if (!this.ctx) return;

            const now = this.ctx.currentTime;

            if (type === 'click') {
                this._tone(540, 720, 0.055, 'sine', 0.08, now);
            } else if (type === 'correct') {
                this._tone(587.33, 587.33, 0.09, 'triangle', 0.14, now);
                this._tone(880, 880, 0.16, 'triangle', 0.14, now + 0.07);
            } else if (type === 'combo') {
                const boost = Math.min(comboCount, 6) * 45;
                this._tone(659.25 + boost, 880 + boost, 0.08, 'triangle', 0.15, now);
                this._tone(987.77 + boost, 1174.66 + boost, 0.16, 'sine', 0.14, now + 0.07);
            } else if (type === 'wrong') {
                this._tone(210, 130, 0.22, 'sawtooth', 0.11, now);
            } else if (type === 'achievement' || type === 'levelup') {
                const notes = type === 'levelup'
                    ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
                    : [587.33, 739.99, 880, 1174.66];
                notes.forEach((f, idx) => {
                    this._tone(f, f, 0.24, 'triangle', 0.13, now + idx * 0.085);
                });
            } else if (type === 'gameover') {
                const notes = [523.25, 659.25, 783.99, 1046.5];
                notes.forEach((f, idx) => {
                    this._tone(f, f, 0.3, 'triangle', 0.12, now + idx * 0.09);
                });
            }
        } catch (e) {
            // Ignore audio errors on restricted devices
        }
    },

    _tone(freqStart, freqEnd, duration, wave, volume, startTime) {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = wave;
        osc.frequency.setValueAtTime(freqStart, startTime);
        if (freqEnd !== freqStart) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startTime + duration);
        }
        gain.gain.setValueAtTime(0.001, startTime);
        gain.gain.linearRampToValueAtTime(volume, startTime + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(startTime);
        osc.stop(startTime + duration + 0.02);
    },

    startBGM() {
        if (!this.bgmEnabled || this.bgmTimer) return;
        this.initContext();
        // Gentle Thai pentatonic-inspired ambient motif (D minor / F major pentatonic)
        const motif = [293.66, 349.23, 392.00, 440.00, 523.25, 440.00, 392.00, 349.23];
        this.bgmTimer = setInterval(() => {
            if (!this.bgmEnabled || !this.ctx || document.hidden) return;
            try {
                const now = this.ctx.currentTime;
                const note = motif[this.bgmStep % motif.length];
                this._tone(note, note, 0.55, 'sine', 0.028, now);
                if (this.bgmStep % 4 === 0) {
                    this._tone(note / 2, note / 2, 0.9, 'triangle', 0.02, now);
                }
                this.bgmStep++;
            } catch (e) {}
        }, 620);
    },

    stopBGM() {
        if (this.bgmTimer) {
            clearInterval(this.bgmTimer);
            this.bgmTimer = null;
        }
    }
};

/* Lightweight Particle Burst Engine */
const ParticleFX = {
    canvas: null,
    ctx: null,
    particles: [],
    rafId: null,

    init() {
        this.canvas = document.getElementById('particle-canvas');
        if (!this.canvas) return;
        this.ctx = this.canvas.getContext('2d');
        this.resize();
        window.addEventListener('resize', () => this.resize());
    },

    resize() {
        if (!this.canvas) return;
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
    },

    burst(x, y, colors = ['#FDE047', '#F59E0B', '#A855F7', '#EC4899'], count = 22) {
        if (!this.canvas || !this.ctx) this.init();
        if (!this.ctx) return;

        for (let i = 0; i < count; i++) {
            const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
            const speed = 2.2 + Math.random() * 4.5;
            this.particles.push({
                x,
                y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - 1.5,
                size: 3 + Math.random() * 4,
                color: colors[i % colors.length],
                alpha: 1,
                decay: 0.02 + Math.random() * 0.015
            });
        }
        if (!this.rafId) this._loop();
    },

    burstCenter(colors, count = 28) {
        this.burst(window.innerWidth / 2, window.innerHeight * 0.38, colors, count);
    },

    _loop() {
        if (!this.ctx || !this.canvas) return;
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.particles = this.particles.filter(p => p.alpha > 0.02);

        for (const p of this.particles) {
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.12;
            p.alpha -= p.decay;

            this.ctx.globalAlpha = Math.max(0, p.alpha);
            this.ctx.fillStyle = p.color;
            this.ctx.beginPath();
            this.ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            this.ctx.fill();
        }
        this.ctx.globalAlpha = 1;

        if (this.particles.length > 0) {
            this.rafId = requestAnimationFrame(() => this._loop());
        } else {
            this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
            this.rafId = null;
        }
    }
};
