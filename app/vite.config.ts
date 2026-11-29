import { defineConfig, defaultClientConditions } from 'vite';

export default defineConfig({
  base: './', // works at any path: local Wi-Fi or GitHub Pages
  server: { fs: { allow: ['..'] } }, // sounds live in ../sounds
  worker: { format: 'es' },
  resolve: {
    // Processor-only ONNX Runtime (14.8 MB, not the 29.5 MB WebGPU build), loaded from public/ort.
    alias: [{ find: /^onnxruntime-web$/, replacement: 'onnxruntime-web/wasm' }],
    conditions: ['onnxruntime-web-use-extern-wasm', ...defaultClientConditions],
  },
});
