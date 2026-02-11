
export class SoundManager {
    constructor() {
        this.audioCtx = null;
        this.enabled = true;
        this.stoneBuffer = null;
        this.isLoading = false;
    }

    init() {
        if (!this.audioCtx) {
            this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            this.loadStoneSound();
        }
    }

    async loadStoneSound() {
        if (this.stoneBuffer || this.isLoading) return;
        this.isLoading = true;
        try {
            const response = await fetch('./Sound/put_stone.mp3');
            const arrayBuffer = await response.arrayBuffer();
            this.stoneBuffer = await this.audioCtx.decodeAudioData(arrayBuffer);
        } catch (e) {
            console.error('Failed to load stone sound:', e);
        } finally {
            this.isLoading = false;
        }
    }

    async playStoneSound() {
        if (!this.enabled) return;
        this.init();
        if (this.audioCtx.state === 'suspended') {
            await this.audioCtx.resume();
        }

        if (!this.stoneBuffer) {
            await this.loadStoneSound();
        }

        if (this.stoneBuffer) {
            const source = this.audioCtx.createBufferSource();
            source.buffer = this.stoneBuffer;
            source.connect(this.audioCtx.destination);
            source.start(0);
        } else {
            // Fallback to generated sound if file fails to load
            const t = this.audioCtx.currentTime;
            const osc = this.audioCtx.createOscillator();
            const gain = this.audioCtx.createGain();

            osc.type = 'triangle';
            osc.frequency.setValueAtTime(800, t);
            osc.frequency.exponentialRampToValueAtTime(100, t + 0.05);

            gain.gain.setValueAtTime(0, t);
            gain.gain.linearRampToValueAtTime(0.8, t + 0.01);
            gain.gain.exponentialRampToValueAtTime(0.01, t + 0.1);

            osc.connect(gain);
            gain.connect(this.audioCtx.destination);

            osc.start(t);
            osc.stop(t + 0.1);

            const osc2 = this.audioCtx.createOscillator();
            const gain2 = this.audioCtx.createGain();

            osc2.type = 'sine';
            osc2.frequency.setValueAtTime(200, t);
            osc2.frequency.exponentialRampToValueAtTime(50, t + 0.1);

            gain2.gain.setValueAtTime(0, t);
            gain2.gain.linearRampToValueAtTime(0.5, t + 0.02);
            gain2.gain.exponentialRampToValueAtTime(0.01, t + 0.15);

            osc2.connect(gain2);
            gain2.connect(this.audioCtx.destination);

            osc2.start(t);
            osc2.stop(t + 0.15);
        }
    }

    playCaptureSound() {
        if (!this.enabled) return;
        this.init();
        // Capture sound: slightly higher pitch, maybe multiple stones hitting
        const t = this.audioCtx.currentTime;

        // Simulating multiple stones rattling
        this._playRattle(t, 1200);
        this._playRattle(t + 0.05, 1500);
        this._playRattle(t + 0.1, 1000);
    }

    _playRattle(startTime, freq) {
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();

        osc.type = 'square'; // harsher sound
        osc.frequency.setValueAtTime(freq, startTime);
        osc.frequency.exponentialRampToValueAtTime(freq / 2, startTime + 0.08);

        gain.gain.setValueAtTime(0, startTime);
        gain.gain.linearRampToValueAtTime(0.3, startTime + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.01, startTime + 0.1);

        osc.connect(gain);
        gain.connect(this.audioCtx.destination);

        osc.start(startTime);
        osc.stop(startTime + 0.1);
    }

    playGameStartSound() {
        if (!this.enabled) return;
        this.init();
        const t = this.audioCtx.currentTime;

        // Simple ascending arpeggio
        this._playNote(t, 440, 0.5); // A4
        this._playNote(t + 0.2, 554.37, 0.5); // C#5
        this._playNote(t + 0.4, 659.25, 1.0); // E5
    }

    _playNote(startTime, freq, duration) {
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();

        osc.type = 'sine';
        osc.frequency.value = freq;

        gain.gain.setValueAtTime(0, startTime);
        gain.gain.linearRampToValueAtTime(0.3, startTime + 0.05);
        gain.gain.linearRampToValueAtTime(0, startTime + duration);

        osc.connect(gain);
        gain.connect(this.audioCtx.destination);

        osc.start(startTime);
        osc.stop(startTime + duration);
    }

    playPassSound() {
        if (!this.enabled) return;
        this.init();
        // A softer sound for pass
        const t = this.audioCtx.currentTime;
        this._playNote(t, 330, 0.3);
    }
}

export const soundManager = new SoundManager();
