// Draws a packed frame on the 480x270 canvas. The layout is documented in core/view/frame.blood.
const HEADER = 4;
const STRIDE = 4;
const ONE = 256;
const CELL = 16;
// Placeholder sprites until core/art exists: [colour, size] for each kind.
const KINDS = [['#d8c37a', 12], ['#4f5b4a', 8], ['#6b5b45', 8], ['#46525c', 6], ['#5e4444', 6]];

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.atlas = makeAtlas();
    this.fit();
    addEventListener('resize', () => this.fit());
  }

  // The largest whole multiple of 480x270 device pixels that fits.
  fit() {
    const dpr = devicePixelRatio || 1;
    const { width, height } = this.canvas;
    const scale = Math.max(1, Math.floor(Math.min(innerWidth * dpr / width, innerHeight * dpr / height)));
    this.canvas.style.width = `${width * scale / dpr}px`;
    this.canvas.style.height = `${height * scale / dpr}px`;
  }

  draw(words) {
    const { ctx, atlas } = this;
    ctx.fillStyle = '#1b1f1c';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    const end = HEADER + words[1] * STRIDE;
    for (let i = HEADER; i < end; i += STRIDE) {
      ctx.drawImage(atlas, words[i] * CELL, 0, CELL, CELL,
        Math.round(words[i + 1] / ONE) - CELL / 2, Math.round(words[i + 2] / ONE) - CELL / 2, CELL, CELL);
    }
    const x = Math.round(words[2] / ONE);
    const y = Math.round(words[3] / ONE);
    ctx.fillStyle = '#e8e2cf';
    ctx.fillRect(x - 4, y, 9, 1);
    ctx.fillRect(x, y - 4, 1, 9);
  }
}

function makeAtlas() {
  const atlas = document.createElement('canvas');
  atlas.width = CELL * KINDS.length;
  atlas.height = CELL;
  const ctx = atlas.getContext('2d');
  KINDS.forEach(([colour, size], kind) => {
    ctx.fillStyle = colour;
    ctx.fillRect(kind * CELL + (CELL - size) / 2, (CELL - size) / 2, size, size);
  });
  return atlas;
}
