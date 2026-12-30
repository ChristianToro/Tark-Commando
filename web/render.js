// Draws a packed frame on the 480x270 canvas. The layout is documented in core/view/frame.blood.
export const HEADER = 32;
export const SPRITE = 4;
export const LINE = 5;
export const H = {
  SPRITES: 1, LINES: 2, CUES: 3, CAM_X: 4, CAM_Y: 5, AIM_X: 6, AIM_Y: 7, PHASE: 8, PHASE_TICKS: 9,
  HP: 10, MAGAZINE: 11, GRENADES: 12, KILLS: 13, HURT: 14, SPREAD: 15,
  GUN: 16, MODE: 17, ROUND: 18, ACTION: 19, PROGRESS: 20, JAMMED: 21, SPARES: 22, LOOSE: 23,
  ARMOUR: 24, ARMOUR_LEFT: 25, CONDITION: 26, KIT: 27, SIGHTS: 28, PREFER: 29,
};
const ONE = 256;

export class Renderer {
  constructor(canvas, atlas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.cell = atlas.cell;
    this.columns = atlas.columns;
    this.atlas = document.createElement('canvas');
    this.atlas.width = atlas.width;
    this.atlas.height = atlas.height;
    this.atlas.getContext('2d').putImageData(new ImageData(atlas.pixels, atlas.width, atlas.height), 0, 0);
    this.fit();
    addEventListener('resize', () => this.fit());
  }

  // The largest whole multiple of 480x270 device pixels that fits.
  fit() {
    const dpr = devicePixelRatio || 1;
    const { width, height } = this.canvas;
    const scale = Math.max(1, Math.floor(Math.min(innerWidth * dpr / width, innerHeight * dpr / height)));
    const root = document.documentElement.style;
    root.setProperty('--width', `${width * scale / dpr}px`);
    root.setProperty('--height', `${height * scale / dpr}px`);
    root.setProperty('--px', `${scale / dpr}px`);
  }

  draw(words) {
    const { ctx, atlas, cell, columns } = this;
    const half = cell / 2;
    const camX = Math.round(words[H.CAM_X] / ONE);
    const camY = Math.round(words[H.CAM_Y] / ONE);
    ctx.fillStyle = '#14160f';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    let i = HEADER;
    let alpha = 255;
    for (const end = i + words[H.SPRITES] * SPRITE; i < end; i += SPRITE) {
      const id = words[i];
      if (words[i + 3] !== alpha) {
        alpha = words[i + 3];
        ctx.globalAlpha = alpha / 255;
      }
      ctx.drawImage(atlas, (id % columns) * cell, Math.floor(id / columns) * cell, cell, cell,
        Math.round(words[i + 1] / ONE) - camX - half, Math.round(words[i + 2] / ONE) - camY - half, cell, cell);
    }

    ctx.strokeStyle = '#ffe9a8';
    ctx.lineWidth = 1;
    for (const end = i + words[H.LINES] * LINE; i < end; i += LINE) {
      ctx.globalAlpha = words[i + 4] / 255;
      ctx.beginPath();
      ctx.moveTo(words[i] / ONE - camX, words[i + 1] / ONE - camY);
      ctx.lineTo(words[i + 2] / ONE - camX, words[i + 3] / ONE - camY);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    if (words[H.HURT] > 0) {
      ctx.fillStyle = `rgba(150, 20, 12, ${words[H.HURT] / 45})`;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }
    if (words[H.PHASE] === 0) this.crosshair(words);
  }

  // The gap shows how far shots may stray.
  crosshair(words) {
    const { ctx } = this;
    const x = Math.round(words[H.AIM_X] / ONE);
    const y = Math.round(words[H.AIM_Y] / ONE);
    const gap = words[H.SPREAD];
    for (const [colour, grow] of [['#10100c', 1], ['#f0ead2', 0]]) {
      ctx.fillStyle = colour;
      for (const [dx, dy, w, h] of [[-gap - 4, 0, 4, 1], [gap + 1, 0, 4, 1], [0, -gap - 4, 1, 4], [0, gap + 1, 1, 4], [0, 0, 1, 1]]) {
        ctx.fillRect(x + dx - grow, y + dy - grow, w + grow * 2, h + grow * 2);
      }
    }
    // A bar under the crosshair for whatever the hands are busy with.
    if (words[H.ACTION] !== 0) {
      ctx.fillStyle = '#10100c';
      ctx.fillRect(x - 11, y + 9, 22, 4);
      ctx.fillStyle = '#e0c878';
      ctx.fillRect(x - 10, y + 10, Math.round(20 * words[H.PROGRESS] / 1024), 2);
    }
  }
}
