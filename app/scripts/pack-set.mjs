// Compress the Blender export for phones (docs/3d-assets-plan.md "Textures: sizes and formats"):
// colour and roughness to KTX2 ETC1S, normal maps to KTX2 UASTC, meshes with meshopt. KTX2 needs KTX-Software's `ktx` tool
// (the macOS .pkg from github.com/KhronosGroup/KTX-Software/releases); without it, textures are packed as WebP.
// Run from app/: node scripts/pack-set.mjs
import { execSync } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';

const tmp = 'assets-src/pack', out = 'public/set/study-set.glb';
mkdirSync(tmp, { recursive: true }); mkdirSync('public/set', { recursive: true });
const run = (cmd) => { console.log('>', cmd); execSync(`npx gltf-transform ${cmd}`, { stdio: 'inherit' }); };

run(`dedup assets-src/study-set.glb ${tmp}/1.glb`);        // light and dark pieces share their meshes
run(`prune ${tmp}/1.glb ${tmp}/2.glb`);
let hasKtx = true;
try { execSync('ktx --version', { stdio: 'ignore' }); } catch { hasKtx = false; }
if (hasKtx) {
  run(`resize ${tmp}/2.glb ${tmp}/3.glb --pattern "*{nor_gl,rough}*" --width 2048 --height 2048`); // 4K colour only where it shows
  run(`uastc ${tmp}/3.glb ${tmp}/4.glb --slots "normalTexture" --level 2 --zstd 18`);
  run(`etc1s ${tmp}/4.glb ${tmp}/5.glb --quality 192`);
} else {
  // ponytail: no KTX-Software here, so WebP. Smaller download but uncompressed on the GPU, hence the smaller sizes.
  console.warn('ktx not found: packing WebP textures (install KTX-Software for KTX2)');
  run(`resize ${tmp}/2.glb ${tmp}/3.glb --pattern "*{nor_gl,rough}*" --width 1024 --height 1024`);
  run(`resize ${tmp}/3.glb ${tmp}/4.glb --width 2048 --height 2048`);
  run(`webp ${tmp}/4.glb ${tmp}/5.glb --quality 88`);
}
run(`meshopt ${tmp}/5.glb ${out} --level medium`);
console.log(out, (statSync(out).size / 1e6).toFixed(1), 'MB');
