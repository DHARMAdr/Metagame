# Metagame — LazyDanger's Elemental Vale

A complete, playable 3D elemental action-RPG that runs in the browser.
Explore a village, pine forest, lake, stone circle and mountain rim as
**LazyDanger**, the winged elementalist. Talk to villagers, defeat slimes,
and shatter the six elemental crystals.

## Play

**Online (GitHub Pages):** after enabling Pages (see *Deploy* below) the game
is served at `https://dharmadr.github.io/Metagame/`.

**Locally** (no build step, no install):

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

> Opening `index.html` as a `file://` URL will not work in most browsers
> because the game uses ES modules — use the tiny server above.

## Controls

| Input | Action |
|---|---|
| WASD / arrows | Move (camera-relative) |
| Shift | Sprint (drains stamina) |
| Space | Jump |
| Mouse drag | Orbit camera |
| Mouse wheel | Zoom |
| Click / F | Cast selected element |
| 1–6 | Select Nature, Water, Fire, Ice, Wind, Earth |
| E | Talk to nearby NPC / advance dialogue |
| M | Mute |
| Esc | Close dialogue |

## What's in the game

- **Rendering:** Three.js, ACES filmic tone mapping, sRGB output, soft
  shadows, gradient sky with sun glow, distance fog, drifting clouds.
- **World:** procedural heightmap terrain with slope/height-based materials
  (grass, dry grass, dirt, rock, sand, snow), animated lake, 240 instanced
  trees, rocks, grass and flowers, timber-framed houses with lit windows,
  a well, market stalls, lanterns, and a ruined stone circle.
- **Character:** articulated player with cloak and animated feathered wings,
  walk/run/jump/cast animation, `LazyDanger` name tag.
- **NPCs & dialogue:** Mira the Herbalist, Bram the Blacksmith and Elder
  Sova patrol, face you, and talk with `[E]` prompts and subtitles.
- **Gameplay:** health/stamina/XP/levels, six-element hotbar, projectiles
  with particles, element-weakness crystals (matching element = double
  damage), hopping slime enemies, quest tracker, live minimap, faint/respawn.
- **Audio:** fully synthesised with WebAudio (no audio files): wind ambience,
  exploration music, elemental cast sounds, surface footsteps, NPC voice
  blips — with Master/Music/SFX/Voice sliders and mute in Settings.
- **Quality settings:** Low/Medium/High (pixel ratio + shadow resolution).

## Project layout

```text
index.html                 HUD, menus, styles, import map
src/main.js                the whole game (renderer, world, gameplay, audio)
assets/manifest.json       optional licensed .glb model slots (see docs/ASSETS.md)
docs/AUDIT.md              Phase 0 audit of the original repo + preservation checklist
docs/ASSETS.md             how to add real licensed 3D models
docs/NEXT_STEPS.md         what to do after this delivery
.github/workflows/ci.yml   syntax/manifest checks on every push
.github/workflows/pages.yml  deploy to GitHub Pages on every push to main
```

## Deploy (GitHub Pages, one-time)

1. On GitHub open **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Push to `main` (or re-run the *Deploy to GitHub Pages* workflow under
   the **Actions** tab). The site URL appears in the workflow summary.

## Tech

Three.js r160 via CDN import map. No bundler, no dependencies to install.
Optional `.glb` assets load through `GLTFLoader` when enabled in the manifest.
