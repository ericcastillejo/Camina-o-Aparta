(function (root) {
  class GameAudio {
    constructor() {
      this.enabled = true;
      this.ctx = null;
    }

    _ensureCtx() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    setEnabled(val) {
      this.enabled = Boolean(val);
    }

    toggle() {
      this.enabled = !this.enabled;
      return this.enabled;
    }

    playTone(freq, duration = 0.14, type = 'sine', volume = 0.14, delay = 0) {
      const ctx = this._ensureCtx();
      if (!ctx) return;

      const start = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    }

    playGreen() {
      this.playTone(523.25, 0.12, 'triangle', 0.15, 0);
      this.playTone(659.25, 0.16, 'triangle', 0.16, 0.09);
    }

    playWarning() {
      this.playTone(740, 0.09, 'triangle', 0.14, 0);
      this.playTone(880, 0.09, 'triangle', 0.15, 0.14);
      this.playTone(988, 0.11, 'triangle', 0.16, 0.28);
    }

    playRed() {
      this.playTone(220, 0.16, 'sawtooth', 0.14, 0);
      this.playTone(164.81, 0.28, 'sawtooth', 0.15, 0.11);
    }

    playCaught() {
      this.playTone(190, 0.14, 'square', 0.18, 0);
      this.playTone(130, 0.25, 'sawtooth', 0.18, 0.12);
      this.playTone(95, 0.35, 'sawtooth', 0.15, 0.26);
    }

    playCountdownTick(finalStep = false) {
      this.playTone(finalStep ? 880 : 440, finalStep ? 0.22 : 0.1, 'triangle', 0.14, 0);
    }

    playSlap(hit = true) {
      if (hit) {
        this.playTone(340, 0.06, 'square', 0.16, 0);
        this.playTone(150, 0.12, 'sawtooth', 0.18, 0.04);
      } else {
        this.playTone(260, 0.07, 'sine', 0.09, 0);
      }
    }

    playGoal() {
      this.playTone(587.33, 0.11, 'triangle', 0.15, 0);
      this.playTone(880, 0.18, 'triangle', 0.16, 0.09);
    }

    playVictory() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => {
        this.playTone(n, 0.22, 'triangle', 0.16, idx * 0.11);
      });
    }

    playPickup() {
      this.playTone(659.25, 0.08, 'triangle', 0.14, 0);
      this.playTone(987.77, 0.12, 'triangle', 0.15, 0.06);
    }

    playItem() {
      this.playTone(523.25, 0.08, 'sine', 0.14, 0);
      this.playTone(783.99, 0.14, 'sine', 0.15, 0.06);
    }

    playPower() {
      this.playTone(392, 0.1, 'sawtooth', 0.12, 0);
      this.playTone(523.25, 0.16, 'triangle', 0.14, 0.09);
    }

    playSabotage() {
      this.playTone(311.13, 0.09, 'square', 0.13, 0);
      this.playTone(233.08, 0.16, 'sawtooth', 0.13, 0.08);
    }
  }

  root.GameAudio = GameAudio;
})(window);
