# High-res 3D board and pieces plan

Nov 29, 2026

Build our own board and pieces in Blender, texture them with free CC0 scanned wood, and keep fine detail in compressed textures rather than triangles. That gives a much sharper board that still runs at 60 fps on a mid-range phone, in a 20 to 25 MB one-time download (smaller sets for lower-end phones). The test render below confirms the geometry fixes work, and that code-drawn wood grain has reached its limit. Three quality tiers and a 2D fallback keep older phones playable.

## Why the mockup board looks low-res

The mockup is built entirely in code, with no texture or model files, so detail stops where the code stops. Read from `chess-mockups/scene.js` and the test render:

- **Wood is drawn, not photographed.** Each wood is a 512 px canvas of sine-wave lines plus noise. Each square samples 30% of it, so a square gets about 150 px of grain. On a phone at 2x that is half the pixels the square fills on screen.
- **Colour only, no surface.** There are no normal, roughness or ambient-occlusion maps, so the clearcoat reflects off a perfectly flat surface. Real lacquered wood shows pores and slight grain relief in highlights.
- **Pieces are simple lathe profiles.** About 15 to 20 profile points per piece with 64 segments. Edges are hard, there are no fine collars or beads, and the knight is a flat extruded outline, which is the most obvious tell.
- **No contact detail.** No felt pads, no baked occlusion under pieces, and squares are sharp-edged boxes with no bevel or seam between them.
- **Shadows are soft but coarse.** One 2048 px shadow map covers the whole desk, so piece shadows are a few texels wide.

The lighting, tone mapping and camera are already in good shape and carry over.

## Asset sources and licences

Use CC0 or CC BY 4.0 assets only. Both can ship inside an AGPL app, because the art stays under its own licence beside the code. CC BY needs a credit line in the app's About screen and in `CREDITS.md`, as the sound pack already does.

| Source | What we'd take | Licence | Fit |
| --- | --- | --- | --- |
| [ambientCG](https://licenseorg.com/guide/3d-assets/ambientcg) | Walnut, maple, mahogany veneers; leather; felt; brushed brass. Up to 8K with colour, normal, roughness, AO. | CC0, no credit needed | Best source for board and desk surfaces |
| Poly Haven (polyhaven.com) | Wood and fabric textures; interior HDRIs for reflections | CC0 | Second texture source; an evening interior HDRI replaces our hand-made reflection room |
| [Khronos "A Beautiful Game"](https://github.com/KhronosGroup/glTF-Sample-Assets/blob/main/Models/ABeautifulGame/README.md) | Full chess set, one mesh per piece, PBR | CC BY 4.0 (ASWF, Ed Mackey) | Benchmark and quality reference only. Glass-topped pawns and a 43 MB file do not suit our walnut set |
| Self-made in Blender | Board, frame, all 6 piece designs, knight sculpt | Ours, AGPL or CC BY-SA | Recommended for the pieces |

**Avoid:** anything NC (non-commercial) or ND (no derivatives), which conflict with AGPL users' right to modify and redistribute. Also avoid CGTrader, TurboSquid and Sketchfab "Standard" or "Editorial" licences, which forbid redistributing the files in open source. A Sketchfab model marked CC BY is fine, if we check the licence badge on the page itself.

I could not open Poly Haven or ambientCG from this environment, so the specific texture picks are made at build time. Both libraries are CC0 across the board.

## Modelling approach

Model the board and all six pieces ourselves in Blender, export glTF, and keep the code-built scene only for the room. Our own set fits the "custom designed, not a generic theme" goal, and the licence is ours.

**Pieces**

1. Draw one original side profile per piece from Staunton proportions, in our own style (a slimmer study set with a fine brass collar on king and queen, approved 29 Nov).
2. Turn each profile with Blender's Screw modifier into a high-detail version (about 200k triangles) with real beads, coves and soft edges.
3. Build a light game version (pawn 3k to 5k triangles, king and queen 8k to 12k) and bake the fine detail into normal and ambient-occlusion maps.
4. Unwrap so the grain runs up the piece, the way a turned piece really looks.
5. Add a green baize pad under each base.

**Knight.** This is the hardest piece and the most visible tell today. It needs a sculpt, not a profile. Plan for one sculpt shared by both colours, with a backup of commissioning a modeller if ours does not land. Everything else can be scripted in Blender, which I can run headless in the cloud.

**Board.** One mesh with 64 squares, each with a 0.5 mm micro-bevel and a dark seam between them, a moulded frame, a brass inlay line and engraved coordinates in the normal map. Each square takes its own crop of a scanned veneer, so no two squares repeat.

**Detail lives in textures, not triangles.** Fine turning lines, pores and engraving all go into baked maps. That keeps the whole set under the triangle budget below.

## Textures: sizes and formats

Ship textures as KTX2: ETC1S for colour, UASTC for normal maps, as [Don McCurdy's format guide](https://www.donmccurdy.com/2024/02/11/web-texture-formats/) recommends. GPU texture formats use 4 to 8 times less memory than JPEG or PNG once loaded, and a 4096 px image unpacked to plain RGBA takes about 90 MB of phone memory.

| Asset | High tier | Low tier | Maps |
| --- | --- | --- | --- |
| Board squares (maple + walnut atlas) | 4096 px | 1024 px | colour, normal, roughness/AO packed |
| Board frame and brass inlay | 2048 px | 1024 px | colour, normal, roughness/AO |
| Light pieces (shared by all 16) | 2048 px | 512 px | colour, normal, AO |
| Dark pieces (shared by all 16) | 2048 px | 512 px | colour, normal, AO |
| Brass collars (king, queen) | 1024 px | 256 px | normal, roughness |
| Knight detail | 2048 px | 512 px | normal, AO |
| Desk, leather, room | 4096 px | 1024 px | colour + baked light |
| Reflection environment | 256 px HDR cube | 128 px | prefiltered |

Targets: about **90 MB of GPU memory on high, 15 MB on low**, and **20 to 25 MB of download** for the whole 3D set on high, inside the owner's 30 MB ceiling (29 Nov). Low and medium phones download only their own smaller set (about 4 MB). The service worker caches it once, so offline play pays it only on install. GPU memory stays under 100 MB because iPhone Safari closes pages that use much more.

The pipeline is Blender export, then [glTF Transform](https://gltf-transform.dev) for meshopt compression, KTX2 and de-duplication. It is one command and runs in CI.

## Lighting and rendering

Keep today's mood (brass desk lamp, rainy window, fire flicker) and move most of its cost out of the live frame.

- **Bake the room.** Desk, books and walls get their lamp and window light baked in Blender. Only the board and pieces are lit live.
- **Real reflections.** Swap the hand-made reflection room for a CC0 evening-interior HDRI from Poly Haven, prefiltered small. Lacquer and brass need it most.
- **One live shadow, fitted to the board.** A single 2048 px shadow from the lamp covers only the 8x8 area, so piece shadows get about four times sharper than today's desk-wide map.
- **Contact shadows that move with pieces.** Each piece carries a baked soft-shadow disc. It looks grounded and costs almost nothing, even mid-air while a piece is lifted.
- **Window gobo and fire flicker** stay as cheap light tricks on high. Low tier drops the gobo shadow.
- **Post-processing.** Neutral or AgX tone mapping (built into current three.js), SMAA anti-aliasing, and light bloom on brass on high tier only. Depth of field only on the home screen, never in play, so the board stays readable.

## Phone performance budgets and fallbacks

Target 60 fps on a mid-range phone from the last four years (for example a Pixel 7a, Galaxy A54 or iPhone 12), and never below 30 fps on the low tier. These budgets are my working estimates from typical three.js mobile practice, to be confirmed on real phones.

**Update 29 Nov:** every player's phone is at least iPhone 17 class, and the first Android test held 60 fps on High with no slow frames. So High becomes the default, and an **Ultra** tier sits above it: 4096 px piece textures, a 4096 px soft shadow, screen-space ambient occlusion and up to 3x screen sharpness. Medium and Low stay only as automatic fallbacks for heat or low battery.

| Budget | High | Medium | Low |
| --- | --- | --- | --- |
| Frame time | 16 ms (60 fps) | 16 ms | 33 ms (30 fps) |
| Triangles on screen | 250k | 150k | 80k |
| Draw calls | under 60 | under 60 | under 40 |
| GPU texture memory | 90 MB | 40 MB | 15 MB |
| Render resolution | 2x screen | 1.5x | 1x + anti-aliasing |
| Live shadow | 2048 px, soft | 1024 px | contact discs only |
| Clearcoat lacquer | yes | yes | no (simpler material) |
| 3D download | 20 to 25 MB | 10 MB set | 4 MB set |

**How the draw-call budget holds:** each piece type is drawn once per colour with instancing, so 32 pieces cost 12 draw calls, not 32 or more.

**Choosing a tier.** Pick the starting tier from the phone's GPU on first launch (the MIT-licensed `detect-gpu` library does this). Then a frame-time governor steps down a tier if frames average over 20 ms for two seconds, and remembers the choice.

**Battery and heat.** Render only when something moves: a move, the fire flicker at 15 fps, or a camera drag. A still board between moves should cost close to nothing.

**Last fallback.** If WebGL2 is missing or the low tier still stutters, switch to the flat 2D board with the same study styling, so the game always works.

## Test render and benchmark

The test shows that geometry fixes help a lot and code-drawn grain has hit its ceiling. I rendered the mockup scene twice from the same close camera: as it is today, and with 2048 px wood, generated normal and roughness maps, bevelled squares with seams, smooth turned profiles and felt pads.

**What improved:** soft rounded collars and bases, visible seams and bevels between squares, sharper shadows, and grain that reacts to light.

**What did not:** 2048 px drawn grain looks like brushed metal up close, not wood. That is the case for scanned veneer textures. The knight is still the flat cut-out, which needs the sculpt.

&#91;image: Close-up of the mockup board today beside the high-res test render\]

| Scene | Triangles | Draw calls | Textures |
| --- | --- | --- | --- |
| Mockup today, full board | 121k | 179 | 14 |
| High-res test, full board | 1.83M | 211 | 22 |
| Khronos "A Beautiful Game" set | about 1.5M | 15 meshes | 32 at 2048 px |

The test deliberately ignored budgets. Its 1.8 million triangles come from smoothing in geometry, which the production pieces will bake into normal maps instead.

The Khronos set is a useful warning. As published it is 43 MB, and its 32 uncompressed 2048 px textures would need roughly 700 MB of GPU memory, far over any phone. One glTF Transform command (1024 px WebP, meshopt, 50% simplify) cut the file to 4.8 MB in 3.5 seconds. With KTX2 that is the pipeline we would use.

Frame rates from this cloud machine are software-rendered and mean nothing for phones. A real benchmark needs a phone: next step 2 below.

Files: `chess-3d-plan/` in project files has the full renders (`today_close.png`, `hi_close.png`, wide shots) and the test scene `scene_hi.js`.

## Next steps and open decisions

1. **Status 29 Nov:** piece design approved. That is The Study Set draft 3, collector style, with darkened walnut for the dark side. The phone test is done on one Android (High tier smooth). Next is the final high-detail model and the knight sculpt.
2. **Approve the approach:** our own Blender-made set plus CC0 scanned textures (recommended), or adopt a CC BY set and restyle it.
3. **Phone benchmark page.** I publish a test page with the board at all three tiers and an fps readout. You and a friend open it on your phones, and we set the low-tier floor from the results.
4. **Piece design sheet.** I draw the six original profiles side by side for your approval before any modelling.
5. **Board and texture picks.** Choose the maple and walnut veneers from ambientCG and Poly Haven, and build the board mesh.
6. **Knight sculpt,** then the export pipeline, then hand the asset pack to the build.

Open questions:

- [x] Phones: a mix of iPhones and Androids. Test on at least one of each; the oldest model sets the low tier.
- [x] Brass collar on king and queen: yes.
- [x] Download size: up to 30 MB is fine if it improves quality.
