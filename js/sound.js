// Bipes de onda quadrada, como o alto-falante dos celulares antigos.

const TUNES = {
  key: [[1200, 25]],
  start: [[660, 70], [880, 70], [1320, 110]],
  eat: [[1000, 35], [1500, 45]],
  spawn: [[1760, 40], [0, 40], [1760, 40]],
  bonus: [[1050, 50], [1320, 50], [1570, 50], [2100, 90]],
  die: [[440, 110], [330, 110], [220, 220]],
  record: [[880, 90], [1100, 90], [1320, 90], [0, 50], [1320, 70], [1760, 200]],
};

const BUZZ = { eat: 15, bonus: [20, 30, 20], die: 160 };

export class Sound {
  constructor() {
    this.enabled = true;
    this.ctx = null;
  }

  // Navegadores só liberam áudio depois de um toque ou tecla.
  unlock() {
    const Ctx = window.AudioContext ?? window.webkitAudioContext;
    if (!this.ctx && Ctx) this.ctx = new Ctx();
    if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  play(name) {
    if (!this.enabled) return;
    if (BUZZ[name] && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(BUZZ[name]);
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.connect(gain).connect(this.ctx.destination);
    let t = this.ctx.currentTime;
    osc.start(t);
    for (const [freq, ms] of TUNES[name]) {
      gain.gain.setValueAtTime(freq ? 0.05 : 0, t);
      if (freq) osc.frequency.setValueAtTime(freq, t);
      t += ms / 1000;
    }
    gain.gain.setValueAtTime(0, t);
    osc.stop(t);
  }
}
