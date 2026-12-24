# Next steps for you

## 1. Play it (2 minutes)
- Locally: unzip, run `python3 -m http.server 8000` in the folder, open
  `http://localhost:8000`.
- Or on GitHub Pages: repo **Settings → Pages → Source: GitHub Actions**,
  then check the **Actions** tab — the deploy workflow gives you the URL
  (`https://dharmadr.github.io/Metagame/`).

## 2. Test checklist (blueprint §9, condensed)
- [ ] WASD movement, Shift sprint, Space jump feel right
- [ ] Drag camera + wheel zoom; camera doesn't clip through hills badly
- [ ] Minimap arrow/NPC/crystal markers move correctly
- [ ] `LazyDanger` name tag visible; HP/stamina bars drain and refill
- [ ] All six elements cast (1–6 + click); matching element hits its
      crystal harder (Nature=green crystal by the stone circle, etc.)
- [ ] `[E] Talk` appears only near Mira/Bram/Sova; dialogue advances/closes
- [ ] Slimes hop toward you and bonk you; fainting respawns you in the village
- [ ] Settings: quality Low/Medium/High, all four volume sliders, mute (M)
- [ ] Shatter all 6 crystals, return to Elder Sova for the reward

## 3. Make it yours
- **Real models:** follow `docs/ASSETS.md` to drop in licensed `.glb`
  houses/characters — no code changes needed.
- **Balance:** tweak numbers at the top of the gameplay sections in
  `src/main.js` (speeds, HP, XP, crystal HP).
- **New areas/quests:** crystal and NPC definitions are small data arrays
  in `src/main.js` — copy an entry to add more.
- **Sound files:** the audio is synthesised; to use recorded music/SFX,
  load them in `AudioSys.init()` and route through the existing buses.

## 4. Care / maintenance
- Every push to `main` runs CI (syntax + manifest check) and redeploys Pages.
- Keep asset licenses recorded in `assets/manifest.json`.
- If you add large `.glb` files, watch repo size; consider Git LFS beyond
  ~100 MB total.
