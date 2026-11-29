// Copy the engine files that are loaded at runtime (not bundled) into public/.
import { cpSync, mkdirSync } from 'node:fs';
const files = {
  'node_modules/stockfish/bin/stockfish-19-lite-single.js': 'public/sf/',
  'node_modules/stockfish/bin/stockfish-19-lite-single.wasm': 'public/sf/',
  'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs': 'public/ort/',
  'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm': 'public/ort/',
  'node_modules/three/examples/jsm/libs/basis/basis_transcoder.js': 'public/basis/',
  'node_modules/three/examples/jsm/libs/basis/basis_transcoder.wasm': 'public/basis/',
};
for (const [src, dir] of Object.entries(files)) { mkdirSync(dir, { recursive: true }); cpSync(src, dir + src.split('/').pop()); }
