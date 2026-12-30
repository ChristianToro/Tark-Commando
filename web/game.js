// Wraps the tc_* exports. Runs unchanged in the browser and in Node, so tests use the real one.

export const INPUT_BYTES = 16;
const FRAME_VERSION = 5;
const SOUNDS = 25;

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

  // `crowd` opens the stress test with that many enemies.
  open(seed, crowd = 0) {
    if (this.handle) this.close();
    this.view(this.inputPtr, INPUT_BYTES).setBigUint64(0, seed, true);
    this.view(this.inputPtr, INPUT_BYTES).setUint32(8, crowd, true);
    this.handle = this.x.tc_open(this.inputPtr, INPUT_BYTES);
    if (!this.handle) throw new Error('tc_open failed');
  }

  // `cmd` is one action on the bag screen (bags.js), or 0.
  step(buttons, aimX, aimY, cmd = 0) {
    const v = this.view(this.inputPtr, INPUT_BYTES);
    v.setUint32(0, buttons, true);
    v.setInt32(4, aimX, true);
    v.setInt32(8, aimY, true);
    v.setUint32(12, cmd, true);
    if (this.x.tc_step(this.handle, this.inputPtr, INPUT_BYTES) !== 1) throw new Error('tc_step refused');
  }

  // Runs an export that fills the shared output buffer, growing the buffer if it asks for more.
  fill(write) {
    let size = write(this.outPtr, this.outSize) >>> 0;
    if (size > this.outSize) {
      this.x.blood_free(this.outPtr, this.outSize);
      // Some headroom, so a busier frame doesn't grow it again.
      this.outSize = Math.ceil(size * 1.5 / 16) * 16;
      this.outPtr = this.alloc(this.outSize);
      size = write(this.outPtr, this.outSize) >>> 0;
    }
    return size;
  }

  // Returns the draw list (core/view/frame.blood). It is only valid until the next call into the game.
  frame() {
    const size = this.fill((ptr, len) => this.x.tc_frame(this.handle, ptr, len));
    if (size === 0) throw new Error('tc_frame refused');
    const words = new Int32Array(this.x.memory.buffer, this.outPtr, size / 4);
    if (words[0] !== FRAME_VERSION) throw new Error(`unknown frame version ${words[0]}`);
    return words;
  }

  // The sprite atlas, copied out of WebAssembly memory.
  atlas() {
    const size = this.fill((ptr, len) => this.x.tc_atlas(ptr, len));
    const [width, height, cell, columns] = new Uint32Array(this.x.memory.buffer, this.outPtr, 4);
    const pixels = new Uint8ClampedArray(this.x.memory.buffer, this.outPtr + 16, size - 16).slice();
    return { width, height, cell, columns, pixels };
  }

  // The names behind the gun, round and kit numbers in a frame.
  names() { return this.json((ptr, len) => this.x.tc_names(ptr, len)); }

  // The bag screen and raid report (core/view/panel.blood). Overwrites the last frame.
  panel() { return this.json((ptr, len) => this.x.tc_view(this.handle, ptr, len)); }

  json(write) {
    const size = this.fill(write);
    return JSON.parse(new TextDecoder().decode(new Uint8Array(this.x.memory.buffer, this.outPtr, size)));
  }

  // Every sound as mono 22050 Hz samples from -1 to 1, indexed by sound id.
  sounds() {
    return Array.from({ length: SOUNDS }, (_, id) => {
      const size = this.fill((ptr, len) => this.x.tc_sfx(id, ptr, len));
      return Float32Array.from(new Int16Array(this.x.memory.buffer, this.outPtr, size / 2), (v) => v / 32768);
    });
  }

  hash() { return BigInt.asUintN(64, this.x.tc_hash(this.handle)); }

  close() {
    this.x.tc_close(this.handle);
    this.handle = 0n;
  }
}
