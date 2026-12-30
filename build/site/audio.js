// Plays the sound cues listed in a frame. Quieter with distance, panned by side.
import { H, HEADER, LINE, SPRITE } from './render.js';

const RATE = 22050;
const HEARING_PX = 420;

export class Audio {
  constructor(sounds) {
    this.sounds = sounds;
    this.last = 0;
    this.played = 0;
    // Browsers only allow sound after a click or key press.
    const start = () => {
      if (this.ctx) return;
      this.ctx = new AudioContext();
      this.out = this.ctx.createDynamicsCompressor();
      const volume = this.ctx.createGain();
      volume.gain.value = 0.45;
      this.out.connect(volume).connect(this.ctx.destination);
      this.buffers = this.sounds.map((samples) => {
        const buffer = this.ctx.createBuffer(1, samples.length, RATE);
        buffer.copyToChannel(samples, 0);
        return buffer;
      });
    };
    addEventListener('pointerdown', start);
    addEventListener('keydown', start);
  }

  play(words) {
    let i = HEADER + words[H.SPRITES] * SPRITE + words[H.LINES] * LINE;
    for (const end = i + words[H.CUES] * 4; i < end; i += 4) {
      if (words[i] <= this.last) continue;
      this.last = words[i];
      if (!this.ctx) continue;
      const dx = (words[i + 2] - words[H.CAM_X]) / 256 - 240;
      const dy = (words[i + 3] - words[H.CAM_Y]) / 256 - 135;
      const near = 1 - Math.hypot(dx, dy) / HEARING_PX;
      if (near <= 0) continue;
      const source = this.ctx.createBufferSource();
      source.buffer = this.buffers[words[i + 1]];
      // Slight pitch changes keep automatic fire from sounding like a loop.
      source.playbackRate.value = 0.94 + Math.random() * 0.12;
      const gain = this.ctx.createGain();
      gain.gain.value = near;
      const pan = this.ctx.createStereoPanner();
      pan.pan.value = Math.max(-0.8, Math.min(0.8, dx / 300));
      source.connect(gain).connect(pan).connect(this.out);
      source.start();
      this.played += 1;
    }
  }
}
