# Phase 0 Audit — Metagame

Per the *Realistic 3D Game Upgrade Blueprint*, this audit was done before
implementation.

## What was actually in the repository

`DHARMAdr/Metagame` (default branch `main`, head `3655020`) contained a
single file: `README.md` with the text `# Metagame`. There was **no existing
engine, code, assets, HUD, or build system to preserve in the repo itself** —
so the game was recreated completely as a new, self-contained web game,
implementing every system the blueprint lists as non-negotiable:

| Blueprint requirement | Status in this build |
|---|---|
| Player movement, camera, jumping | WASD camera-relative, drag-orbit + zoom camera, Space jump with gravity |
| Collision / ground detection | Terrain-height ground truth shared by mesh + gameplay; circle colliders for buildings, trees, rocks, props |
| Minimap with markers | Live canvas minimap: player arrow, NPCs, crystals, lake, village |
| Player name tag `LazyDanger` | Sprite name tag above the player + HUD name |
| Health and stamina bars | HUD bars + XP bar and level |
| Elemental hotbar: Nature, Water, Fire, Ice, Wind, Earth | 6-slot hotbar, keys 1–6, click to select |
| Menus / settings | Start screen, settings panel (quality, Master/Music/SFX/Voice, mute) |
| Rendering upgrade | ACES tone mapping, sRGB, PCF soft shadows, fog, sky shader |
| Environment | Heightmap terrain, PBR-style materials, instanced foliage/rocks, modular houses |
| Character + wings + animation | Articulated player, feathered animated wings, walk/jump/cast states |
| NPCs + `[E] Talk` + dialogue | 3 NPCs, patrol, look-at, dialogue with subtitles |
| Spatial-ish audio + categories | Synthesised ambience/music/SFX/voice with separate buses |
| Quality presets | Low / Medium / High |

## Honest limitations (blueprint §3, final-art rule)

The blueprint asks for properly authored, licensed models instead of
primitive-built final art. No licensed model files were provided with the
project and none are bundled here, so the shipped world uses carefully
shaded procedural geometry + procedural canvas textures (wood grain, stone
block, roof shingles, plaster) as the **fallback art**, and the game includes
a real asset pipeline for dropping in licensed `.glb` models without code
changes — see `docs/ASSETS.md`. Nothing in this repo claims a CC0/commercial
license for any external asset, because no external assets are included.
Three.js (MIT) is loaded from the jsDelivr CDN.

## Verification performed

- `node --check src/main.js` — syntax valid.
- `assets/manifest.json` parsed as JSON in CI.
- Manual code review of the game loop, input, dialogue, casting, collision.
- Not tested: real-browser frame rate on your hardware, and GitHub Pages
  until you enable it once in Settings (see `docs/NEXT_STEPS.md`).
