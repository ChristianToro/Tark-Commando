// Wraps the tc_* exports. Runs unchanged in the browser and in Node, so tests use the real one.

export const INPUT_BYTES = 12;
const FRAME_VERSION = 1;

export class Game {
  static async load(bytes, seed = 1n) {
    const { instance } = await WebAssembly.instantiate(bytes, {});
    return new Game(instance.exports, seed);
  }

  constructor(exports, seed) {
    this.x = exports;
    this.x.__wasm_call_ctors?.();
    this.inputPtr = this.alloc(INPUT_BYTES);
    this.outSize = 1024;
    this.outPtr = this.alloc(this.outSize);
    this.handle = 0n;
    this.open(seed);
  }

  get memoryBytes() { return this.x.memory.buffer.byteLength; }

  alloc(size) {
    const ptr = this.x.blood_alloc(size, 16) >>> 0;
    if (ptr === 0) throw new Error(`out of WebAssembly memory (${size} bytes)`);
    return ptr;
  }

  // Views die whenever memory grows, so make them right before use.
  view(ptr, size) { return new DataView(this.x.memory.buffer, ptr, size); }

  open(seed) {
    if (this.handle) this.close();
    this.view(this.inputPtr, INPUT_BYTES).setBigUint64(0, seed, true);
    this.handle = this.x.tc_open(this.inputPtr, 8);
    if (!this.handle) throw new Error('tc_open failed');
  }

  step(buttons, aimX, aimY) {
    const v = this.view(this.inputPtr, INPUT_BYTES);
    v.setUint32(0, buttons, true);
    v.setInt32(4, aimX, true);
    v.setInt32(8, aimY, true);
    if (this.x.tc_step(this.handle, this.inputPtr, INPUT_BYTES) !== 1) throw new Error('tc_step refused');
  }

  // Returns the draw list. It is only valid until the next call into the game.
  frame() {
    let size = this.x.tc_frame(this.handle, this.outPtr, this.outSize) >>> 0;
    if (size > this.outSize) {
      this.x.blood_free(this.outPtr, this.outSize);
      this.outSize = size;
      this.outPtr = this.alloc(size);
      size = this.x.tc_frame(this.handle, this.outPtr, this.outSize) >>> 0;
    }
    if (size === 0) throw new Error('tc_frame refused');
    const words = new Int32Array(this.x.memory.buffer, this.outPtr, size / 4);
    if (words[0] !== FRAME_VERSION) throw new Error(`unknown frame version ${words[0]}`);
    return words;
  }

  hash() { return BigInt.asUintN(64, this.x.tc_hash(this.handle)); }

  close() {
    this.x.tc_close(this.handle);
    this.handle = 0n;
  }
}
