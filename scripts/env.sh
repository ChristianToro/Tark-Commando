# Source this for the Blood toolchain; it changes only the current shell. Existing overrides win.
_llvm="$HOME/.local/opt/llvm-18/usr/lib/llvm-18/bin"
export PATH="$HOME/.blood/bin:$PATH"
export BLOOD_CC="${BLOOD_CC:-$_llvm/clang}"
export BLOOD_WASM_LD="${BLOOD_WASM_LD:-$_llvm/wasm-ld}"
unset _llvm
