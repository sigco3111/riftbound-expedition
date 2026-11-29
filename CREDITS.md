# Credits and licenses

Game code in this repository (index.html, main.js, data.js, style.css) is original work. three.js (MIT) is bundled under `lib/` (see lib/THREE_LICENSE.txt). No code or assets from the Lanternfall project are used.

## Heroes (21), CC0 1.0
Quaternius, "Ultimate Modular Men Pack" (11 models, mirrored per model on https://poly.pizza/bundle/Ultimate-Modular-Men-Pack-ZiH8muWqwQ) and "Ultimate Modular Women Pack" (10 models, https://quaternius.com/packs/ultimatemodularwomen.html). CC0 1.0.

## Enemies
| Model | Source | License |
|---|---|---|
| Evil Giant Rat | https://opengameart.org/content/evil-giant-rat (author CDmir) | CC0 |
| Skeleton Outlaw | https://opengameart.org/content/skeleton-outlaw-3d-character (author KevDev) | CC0 |
| Lava Golem | https://opengameart.org/content/lava-golem (author gavlig) | CC0 |
| Ogre, T-Rex, Mech | https://patch.gg/create/toolbox/assets/anymove:ogre , anymove:trex , anymove:mech | CC0 |
| Animated Zombie | Quaternius, https://poly.pizza/m/jkrEvQZb8J | CC BY 3.0, credit: Quaternius |

Rat, Lava Golem and Skeleton Outlaw were converted to GLB (texture mapping fixed, Skeleton Outlaw from FBX 6.1 ASCII). Geometry and animation are unchanged.

## Rendering add-ons
Bloom/output post-processing uses the official three.js r160 examples (EffectComposer, RenderPass, UnrealBloomPass, OutputPass, ShaderPass, MaskPass, Pass, CopyShader, LuminosityHighPassShader, OutputShader) under lib/addons/, MIT, same license as three.js (lib/THREE_LICENSE.txt). The ground, road, puddle and grass scenery in scenery.js is original code. The look is a free reinterpretation (blue moonlit night, warm lantern, wet road, fog); no Lanternfall code or assets are used.

## Skill and hit effects
- Effect player: Effekseer for WebGL 1.80.8 (fx/effekseer.min.js, fx/effekseer.wasm), MIT, (c) 2011 Effekseer Project.
- Effect files (fx/effects/): the Sample folder of the official Effekseer 1.80.8 editor release, covered by its notice "All the licenses of these effects are CC-0" (fx/SAMPLES-LICENCE-readme.txt). Contributors named there: Pierre, NextSoft, AndrewFM, tktk, and the Effekseer Project. Copied unedited from the user's fork https://github.com/sigco3111/effekseer-ko (its LICENCE-NOTES.md records the licence check). Credit given as the notice requests.
- The integration code (fxPass, skill/hit mapping in main.js) is original.

## Compass prop
Brass Compass, Grab3D, https://grab3d.com/models/props/compass/ , CC0 1.0 (page states free for personal and commercial use, no attribution required). Used unmodified as assets/props/compass.glb.

## 배경 소품 (에셋 저장소 sigco3111/assets-3d-lowpoly 릴리스 v2.0/v3.0)
- Kenney (kenney.nl), CC0: Car Kit(자동차 7종 GLB), Space Kit(rocksSmall, rocksTall, spaceCraft2: OBJ를 GLB로 변환), Castle Kit(wall, towerSquareArch: OBJ를 GLB로 변환), Tower Defense Kit(weapon_blaster, detail_crystal, detail_crystalLarge)
