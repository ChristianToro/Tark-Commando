// Turns keyboard and mouse into the buttons and aim the game expects. Bits match core/sim/world.blood.
const KEYS = {
  KeyW: 1, ArrowUp: 1, KeyS: 2, ArrowDown: 2, KeyA: 4, ArrowLeft: 4, KeyD: 8, ArrowRight: 8,
  ShiftLeft: 16, ShiftRight: 16,
};

export class Input {
  constructor(canvas) {
    this.down = new Set();
    this.aimX = 0;
    this.aimY = 0;
    addEventListener('keydown', (e) => {
      if (!(e.code in KEYS) || e.ctrlKey || e.metaKey || e.altKey) return;
      this.down.add(e.code);
      e.preventDefault();
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    // A key released while the window is unfocused never sends keyup.
    addEventListener('blur', () => this.down.clear());
    addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.aimX = Math.round((e.clientX - r.left) / r.width * canvas.width * 256);
      this.aimY = Math.round((e.clientY - r.top) / r.height * canvas.height * 256);
    });
  }

  get buttons() {
    let bits = 0;
    for (const code of this.down) bits |= KEYS[code];
    return bits;
  }
}
