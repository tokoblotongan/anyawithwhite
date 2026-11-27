# Adding a New 2D Cut-Out Character

This guide explains how to add a new cut-out puppet character without modifying the movement state machine, physics, or animator.

## 1. Place Transparent PNG Assets

Create a directory for your character under `src/assets/characters/<character_id>/`:

```text
src/assets/characters/hero/
├── parts/
│   ├── torso.png
│   ├── torso_n.png        # Optional tangent-space normal map
│   ├── head.png
│   ├── hair_back.png
│   ├── hair_front.png
│   ├── hair_stray.png
│   ├── jacket_hem_back.png
│   ├── jacket_hem_front.png
│   ├── far_upper_arm.png
│   ├── far_forearm.png
│   ├── far_hand.png
│   ├── far_thigh.png
│   ├── far_shin.png
│   ├── far_foot.png
│   ├── near_upper_arm.png
│   ├── near_forearm.png
│   ├── near_hand.png
│   ├── near_thigh.png
│   ├── near_shin.png
│   └── near_foot.png
├── face/
│   ├── eyes_neutral.png
│   ├── eyes_closed.png
│   ├── brows_neutral.png
│   └── mouth_neutral.png
└── variants/
    ├── crawl_torso.png
    ├── crawl_head.png
    ├── hang_hands.png
    └── push_arms.png
```

- **Albedo PNGs** should use straight RGBA transparency (`alphaTest = 0.5`).
- **Normal maps** (optional): when `normalMap` is provided on a part, `CutoutRig` uses a lit `MeshStandardMaterial` that responds to the key light, rim light, and overhead lamp. When omitted (`null`), the part falls back to flat unlit albedo + cool silhouette rim light.
- **Fallback shapes**: if any PNG is missing, `CutoutTextureBank` automatically generates a colored procedural placeholder shape using the manifest `meta.palette` and `colorKey`.

## 2. Write the Parts Manifest JSON

Create `src/entities/player/data/<character_id>_parts.json` following the schema of `src/entities/player/data/anya_parts.json`:

- **`meta`**:
  - `id`: unique character identifier string.
  - `displayName`: human-readable name.
  - `defaultPixelsPerMeter`: pixel-to-world scale (default `220`, matching a `~304 px` / `1.38 m` tall standing rig).
  - `assetsBasePath`: Vite root path to PNGs (e.g. `"/src/assets/characters/hero"`).
  - `palette`: fallback colors (`jacket`, `trousers`, `skin`, `hair`, `boots`, `outline`).
- **`joints`**: hierarchy map where each joint specifies `parent` (`"facingGroup"` or another joint name) and `offset` (`[xPx, yPx]` relative to its parent joint, Y-up). Keep the standard joint names (`hips`, `torso`, `neck`, `head`, `hair_back`, `hair_stray`, `jacket_hem_back`, `jacket_hem_front`, `face`, `far_*`, `near_*`) so `PlayerAnimator` works automatically.
- **`parts`**: map of part meshes with:
  - `image`: path relative to `assetsBasePath`.
  - `normalMap`: optional relative path or `null`.
  - `size`: `[widthPx, heightPx]`.
  - `pivot`: `[pivotXPx, pivotYPx]` measured in pixels from the **top-left** of the part image.
  - `parent`: target joint name.
  - `zOffset`: layer depth multiplier (negative = behind body, positive = in front of body). Multiplied by `Config.character.zSpacing`.
  - `drawOrder`: integer assigned to `mesh.renderOrder`.
  - `tint`: hex color multiplier (e.g. `"#FFFFFF"`).
- **`face`**: anchor joint, `[widthPx, heightPx]`, `pivot`, per-slot `zOffset`/`drawOrder` (`eyes`, `mouth`, `brows`), and `expressions` mapping `neutral`, `blank`, `scared`, `surprised`, `panting`, `sad`, `eyes_closed`, and `look_away` to layer names + PNG paths.
- **`poseVariants`**: optional state-driven part overrides keyed by `"crawl"`, `"hang"`, and `"push"`. Each entry specifies `replaces` (single part name or array of part names), `image`, `size`, and `pivot`. Missing variants fall back to rotated base parts.

## 3. Register in `src/registry/characters.js`

Import your JSON manifest in `src/registry/characters.js` and add it to `CharacterRegistry` (or call `registerCharacter(id, manifest)`):

```js
import heroManifest from '../entities/player/data/hero_parts.json';

registerCharacter('hero', heroManifest);
```

Then set `Config.character.id = 'hero'` in `src/core/Config.js` (or pass `'hero'` to `new CutoutRig('hero')`) to spawn with the new character.
