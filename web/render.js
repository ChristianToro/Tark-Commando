// Draws a packed frame on the 480x270 canvas. The layout is documented in core/view/frame.blood.
export const HEADER = 60;
export const SPRITE = 4;
export const LINE = 5;
export const H = {
  SPRITES: 1, LINES: 2, CUES: 3, CAM_X: 4, CAM_Y: 5, AIM_X: 6, AIM_Y: 7, PHASE: 8, PHASE_TICKS: 9,
  HP: 10, MAGAZINE: 11, GRENADES: 12, KILLS: 13, HURT: 14, SPREAD: 15,
  GUN: 16, MODE: 17, ROUND: 18, ACTION: 19, PROGRESS: 20, JAMMED: 21, SPARES: 22, LOOSE: 23,
  ARMOUR: 24, ARMOUR_LEFT: 25, CONDITION: 26, MODS: 27, SIGHTS: 28, PREFER: 29,
  ZONES: 30, LIGHT: 35, HEAVY: 36, BROKEN: 37, RELIEF: 38, MEDS: 39, TREAT: 44, PAIN: 45,
  SCREEN: 46, GOODS: 47, TIME: 48, NEAR: 49, EXIT: 50, EXIT_OPEN: 51, LEAVING: 52, ALARM: 53, FARE: 54, MARKING: 55,
  MAP: 56, RULE: 57, BOSS: 58, NOTE: 59,
};
const ONE = 256;
// Head, thorax, stomach, arms, legs: x, y, width, height of each part.
const BODY = [[[7, 0, 6, 6]], [[5, 8, 10, 10]], [[5, 20, 10, 6]], [[0, 8, 3, 15], [17, 8, 3, 15]], [[5, 28, 4, 13], [11, 28, 4, 13]]];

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

    ctx.lineWidth = 1;
    for (const end = i + words[H.LINES] * LINE; i < end; i += LINE) {
      // Negative is a marksman's aiming line.
      ctx.strokeStyle = words[i + 4] < 0 ? '#ff4a30' : '#ffe9a8';
      ctx.globalAlpha = Math.abs(words[i + 4]) / 255;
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
    this.body(words);
    if (words[H.PHASE] === 0 && !words[H.SCREEN]) this.crosshair(words);
    if (words[H.BOSS] > 0) this.boss(words[H.BOSS]);
    const wait = words[H.LEAVING] || words[H.MARKING];
    if (wait > 0) this.leaving(wait / 1024);
  }

  // A small figure, bottom left: each zone goes from green to red, and black when gone. A red edge is
  // a bleed, a white bar a broken bone.
  body(words) {
    const { ctx } = this;
    const x = 8;
    const y = this.canvas.height - 48;
    BODY.forEach((parts, zone) => {
      const left = words[H.ZONES + zone];
      const bit = 1 << zone;
      const bleeds = (words[H.LIGHT] | words[H.HEAVY]) & bit;
      for (const [dx, dy, w, h] of parts) {
        ctx.fillStyle = words[H.HEAVY] & bit ? '#ff2a1a' : bleeds ? '#b8452c' : '#10100c';
        ctx.fillRect(x + dx - 1, y + dy - 1, w + 2, h + 2);
        ctx.fillStyle = left === 0 ? '#1c1a18' : `hsl(${left}, 45%, 42%)`;
        ctx.fillRect(x + dx, y + dy, w, h);
        if (words[H.BROKEN] & bit) {
          ctx.fillStyle = '#f4f0e0';
          ctx.fillRect(x + dx, y + dy + (h >> 1), w, 1);
        }
      }
    });
  }

  // How much fight the boss has left, under the clock. The marks are where he calls for help.
  boss(percent) {
    const { ctx } = this;
    const x = this.canvas.width / 2 - 75;
    ctx.fillStyle = '#10100c';
    ctx.fillRect(x - 1, 31, 152, 6);
    ctx.fillStyle = '#b8382c';
    ctx.fillRect(x, 32, Math.round(1.5 * percent), 4);
    ctx.fillStyle = '#10100c';
    for (const mark of [33, 66]) ctx.fillRect(x + Math.round(1.5 * mark), 32, 1, 4);
  }

  // Fills up while holding out at an exit or marking a place.
  leaving(part) {
    const { ctx } = this;
    const x = this.canvas.width / 2 - 50;
    ctx.fillStyle = '#10100c';
    ctx.fillRect(x - 1, 41, 102, 6);
    ctx.fillStyle = '#c9b04a';
    ctx.fillRect(x, 42, Math.round(100 * part), 4);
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
