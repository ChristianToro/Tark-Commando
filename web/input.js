// Turns keyboard and mouse into the buttons and aim the game expects. Bits match core/sim/world.blood.
const FIRE = 32;
const GRENADE = 64;
const AIM = 2048;
export const BAG = 1048576;
const KEYS = {
  KeyW: 1, ArrowUp: 1, KeyS: 2, ArrowDown: 2, KeyA: 4, ArrowLeft: 4, KeyD: 8, ArrowRight: 8,
  ShiftLeft: 16, ShiftRight: 16, Space: GRENADE, KeyG: GRENADE, KeyR: 128, Enter: 256,
  KeyB: 512, KeyT: 1024, KeyV: 4096, KeyX: 8192, KeyH: 131072,
  KeyE: 262144, KeyF: 524288, Tab: BAG, KeyI: BAG,
  // Guns 1 to 6, as a number in bits 14 to 16.
  Digit1: 1 << 14, Digit2: 2 << 14, Digit3: 3 << 14, Digit4: 4 << 14, Digit5: 5 << 14, Digit6: 6 << 14,
};
const MOUSE = { 0: FIRE, 1: GRENADE, 2: AIM };

export class Input {
  constructor(canvas) {
    // Off in the bunker, where keys and clicks belong to the page.
    this.on = true;
    // A key the page wants for itself just now, such as R while turning an item.
    this.claimed = () => false;
    this.held = new Map();
    this.tapped = 0;
    this.orders = [];
    this.aimX = canvas.width * 128;
    this.aimY = canvas.height * 64;
    const press = (name, bit) => {
      this.held.set(name, bit);
      this.tapped |= bit;
    };
    addEventListener('keydown', (e) => {
      if (!this.on || this.claimed(e.code) || !(e.code in KEYS) || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      if (!e.repeat) press(e.code, KEYS[e.code]);
    });
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('mousedown', (e) => {
      if (!this.on || !(e.button in MOUSE)) return;
      e.preventDefault();
      press(`mouse${e.button}`, MOUSE[e.button]);
    });
    addEventListener('mouseup', (e) => this.held.delete(`mouse${e.button}`));
    addEventListener('contextmenu', (e) => e.preventDefault());
    // Anything released while the window is unfocused never reports it.
    addEventListener('blur', () => this.held.clear());
    addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.aimX = Math.round((e.clientX - r.left) / r.width * canvas.width * 256);
      this.aimY = Math.round((e.clientY - r.top) / r.height * canvas.height * 256);
    });
  }

  // Presses a button once, for things that aren't a key of their own.
  tap(bit) { this.tapped |= bit; }

  // Queues a command from the bag screen. The game takes one a tick.
  order(cmd) { this.orders.push(cmd); }
  takeOrder() { return this.orders.shift() ?? 0; }

  forget() {
    this.held.clear();
    this.tapped = 0;
    this.orders = [];
  }

  // The buttons for one tick. A tap shorter than a tick still counts once.
  take() {
    let bits = this.tapped;
    this.tapped = 0;
    for (const bit of this.held.values()) bits |= bit;
    return bits;
  }
}
