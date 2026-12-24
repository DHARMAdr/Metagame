# Adding real licensed 3D models

The game ships with procedural art so it runs anywhere with zero downloads.
To upgrade to authored models (the blueprint's Phase 2/3 goal):

1. Get a model you have the right to use (your own Blender export, a
   purchased pack, or a verified CC0 source such as Kenney / Quaternius /
   Poly Haven — always record the license).
2. Export/convert it to **`.glb`** (Blender: File → Export → glTF 2.0,
   format *glTF Binary*). Apply scale/rotation first, set the origin at
   ground level, and keep textures embedded.
3. Put the file in `assets/models/`, e.g. `assets/models/house_01.glb`.
4. Add/enable its entry in `assets/manifest.json`:

   ```json
   { "id": "environment.village.house_01",
     "path": "assets/models/house_01.glb",
     "enabled": true,
     "position": [-18, 0.4, -14],
     "scale": 1.0,
     "license": "CC0 — source URL here" }
   ```

5. Reload. The model loads with shadows enabled; if the file is missing or
   broken, the game logs a warning and keeps running on procedural art.

Record every external asset's name, source URL, creator, and license in the
manifest entry — never assume an asset is free for commercial use.
