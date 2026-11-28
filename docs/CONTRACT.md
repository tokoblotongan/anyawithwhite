# PROJECT CONTRACT v1.0
Game: "Anya" - 2.5D side-scrolling stealth-platformer (working title)
All AIs and humans working on this project MUST follow this contract exactly.
If something is missing or unclear, do NOT invent a new convention: list it under "OPEN QUESTIONS" in your answer.

---

## 1. VISION (read once, do not reinterpret)
- Dark, minimalist, mysterious. Reference mood: quiet atmospheric puzzle-platformer (INSIDE-like pacing and lighting). Original characters and story.
- Zero HUD during play. Danger and direction are communicated by light, shadow, sound and body language.
- Movement is weighty and expressive (acceleration, skid, heavy landing, panting).
- Light has a source in the world. Hard key light plus cold ambient. One warm accent only: the red jacket of Anya.
- Death is fast and fair: respawn in under 2 seconds at an invisible checkpoint.
- Content is data-driven: new levels, characters, music, enemies and props are added through data files and registries, not by editing core code.

## 2. STACK AND TOOLING
- Vite, vanilla JavaScript (ES modules), three, lil-gui (debug only).
- No other runtime dependencies. No physics library: custom kinematic AABB collision.
- Package manager: npm. Dev server must work inside Google AI Studio (host 0.0.0.0, port 3000).
- Physics: fixed timestep 60 Hz, interpolated rendering.

## 3. CODE RULES
1. One responsibility per file. Max about 300 lines per file; split if longer.
2. One exported class per file. File name equals class name (PascalCase). Utility files are camelCase.
3. No magic numbers: every tunable value lives in `src/core/Config.js`, grouped by section.
4. Systems communicate ONLY through `EventBus`. No chained cross-imports between systems.
5. Each file starts with a short comment describing its purpose. Public classes and methods have brief JSDoc.
6. 2-space indentation, semicolons, single quotes, camelCase for variables and functions, PascalCase for classes, UPPER_SNAKE_CASE for constants and enum values.
7. Never add a dependency, rename a public method, or change an event name without updating this contract.
8. Optional features (post-processing, shadows, audio) must fail gracefully: log a warning, never blank the screen or crash the loop.
9. Never modify files outside the module you were asked to write. If another file needs a change, describe it in "REQUIRED CHANGES ELSEWHERE".

## 4. FOLDER STRUCTURE
```
anya-game/
  index.html
  package.json
  vite.config.js (or .ts if needed by AI Studio)
  README.md
  public/assets/
    characters/anya/            # PNG parts, normal maps, anya_parts.json
    characters/kiko/
    characters/guard/
    characters/guard_dog/
    environment/
    audio/music/
    audio/sfx/
    ui/
  src/
    main.js
    core/
      Game.js                   # main loop, owns services, scene lifecycle
      Renderer.js               # WebGLRenderer, resize, pixel ratio
      Camera.js                 # side-scroll follow, look-ahead, parallax anchor
      Input.js                  # keyboard and gamepad to action map
      Loader.js                 # textures, JSON, audio loading with fallbacks
      EventBus.js               # on, off, once, emit
      Config.js                 # ALL tunable values
    systems/
      PhysicsSystem.js          # gravity, AABB collision, raycasts, queries
      NoiseSystem.js            # converts player noise to world noise events
      VisionSystem.js           # view cones, line of sight, shadow test
      CheckpointSystem.js       # checkpoints, death, respawn
      AudioSystem.js            # music and sfx, volume by noise and distance
      LightingSystem.js         # lights, shadows, light pools, lamp flicker
    entities/
      Entity.js                 # base class
      player/
        Player.js               # controller, owns state machine and rig
        PlayerStates.js         # state classes and transition rules
        PlayerAnimator.js       # procedural animation (damped springs)
        CutoutRig.js            # 2D cut-out puppet rig inside the 3D scene
        FaceController.js       # expression swapping and blinking
      enemies/
        GuardDog.js
        InsectSwarm.js
        BuildingGuard.js
      companions/
        Kiko.js
      props/
        Box.js
        Platform.js
        FragilePlank.js
        Beam.js
        Lever.js
        Door.js
        LightSource.js
    levels/
      LevelManager.js           # load, unload, reset, switch levels
      LevelBuilder.js           # turns level JSON into entities and geometry
      PlaygroundBuilder.js      # movement test arena
      data/
        playground.json
        level01.json
        level02.json            # later
    registry/
      characters.js
      enemies.js
      props.js
      music.js
      surfaces.js
    fx/
      PostProcessing.js         # bloom, vignette, grain, grading, dither
      Fog.js                    # FogExp2 plus fog planes
      Particles.js              # dust, insects visuals
    network/
      Multiplayer.js            # empty stub for now
    debug/
      DebugPanel.js             # lil-gui, hidden by default, F1
  docs/
    CONTRACT.md
    ARCHITECTURE.md
    LEVEL_FORMAT.md
    ADDING_CONTENT.md
```

## 5. WORLD CONVENTIONS
- Units: 1 unit = 1 meter. Axes: +X right, +Y up, +Z toward camera. Gameplay plane is z = 0.
- Anya: height 1.35 m, collider width 0.45 m. Default facing right (+X). Mirror by scale.x = -1.
- Depth layers (z): foreground silhouettes +3, gameplay 0, mid-background -4, far-background -12, backdrop -25.
- Camera: PerspectiveCamera, low FOV, follows player in X and Y with smoothing and look-ahead in facing direction. The character occupies about 28 to 32 percent of screen height by default.
- Palette: slate grey, near-black, night blue, faded moss. Anya's jacket #B8474B is the only warm color. Outline color #2A1D1A.

## 6. CONFIG SECTIONS AND DEFAULT VALUES (`src/core/Config.js`)
```js
export const Config = {
  physics:  { fixedStep: 1 / 60, gravity: 22, maxFallSpeed: 18 },
  player: {
    height: 1.35, width: 0.45,
    standHeight: 1.3, crouchHeight: 0.8, crawlHeight: 0.45,
    walkSpeed: 2.0, runSpeed: 4.8, crawlSpeed: 0.9, pushSpeed: 1.0, pullSpeed: 0.9,
    groundAccel: 18, groundDecel: 22, airAccel: 9, skidThreshold: 3.5,
    jumpVelocity: 8.2, jumpCutMultiplier: 0.5, coyoteTime: 0.1, jumpBuffer: 0.12,
    stumbleFallHeight: 3.5, deathFallHeight: 7.0,
    ledgeReach: 0.5, ledgeProbeHeight: 1.4, climbDuration: 0.7,
    pantingRunTime: 4.0
  },
  noise:    { maxRadius: 12, idle: 0, walk: 0.35, run: 0.9, crouch: 0.05, crawl: 0.1, landBase: 0.4, push: 0.3 },
  camera:   { fov: 25, distance: 10, heightOffset: 1.2, lookAhead: 1.5, smoothing: 4 },
  light:    { ambientColor: 0x1a2430, ambientIntensity: 0.12, keyColor: 0xcfe3ff, keyIntensity: 1.6, lampFlicker: 0.15 },
  fog:      { color: 0x1c2530, density: 0.035, planes: 3 },
  fx:       { bloomStrength: 0.5, bloomThreshold: 0.7, vignette: 0.4, grain: 0.05, saturation: 0.55, dither: true },
  animation:{ springStiffness: 120, springDamping: 14, turnDuration: 0.12, blinkMin: 3, blinkMax: 6 },
  props:    { fragilePlankBreakDelay: 0.6, fragilePlankRunMultiplier: 0.5, fragilePlankCrawlMultiplier: 2.0, boxMass: 1.0 },
  enemies: {
    guardDog:  { patrolSpeed: 1.5, chaseSpeed: 5.6, hearingRadius: 9, smellRadius: 3, suspiciousTime: 2.5, loseInterestTime: 4 },
    guard:     { patrolSpeed: 1.3, chaseSpeed: 4.2, viewDistance: 9, viewAngleDeg: 40, searchTime: 5 },
    insects:   { swarmSize: 40, speed: 1.2, attractRadius: 8, slowFactor: 0.6 }
  },
  respawn:   { fadeOut: 0.4, fadeIn: 0.5 }
};
```
Any new tunable value must be added here with a default and mentioned in your answer.

## 7. INPUT ACTION MAP (`Input.js` exposes actions, not raw keys)
| Action | Keyboard | Value |
|---|---|---|
| moveX | A/D, Left/Right | -1..1 |
| run | Shift (held) | bool |
| crouch | S, Down (held) | bool |
| jump | Space | pressed, held, released |
| climb | W, Up | bool |
| interact | E | pressed, held |
| debugToggle | F1 | pressed |
| reset | R | pressed |

`input.state` returns `{ moveX, run, crouch, jump:{pressed,held,released}, climb, interact:{pressed,held}, debugToggle, reset }`, updated once per fixed step.

## 8. PLAYER STATE MACHINE
States (enum `PlayerState` in PlayerStates.js): IDLE, WALK, RUN, CROUCH, CRAWL, JUMP, FALL, LAND, HANG, CLIMB, PUSH, PULL, DEAD.
Rules:
- IDLE/WALK/RUN: moveX drives speed; run needs `run` held and not crouching.
- crouch held: IDLE/WALK/RUN to CROUCH. CROUCH with moveX to CRAWL. If headroom is blocked, force CROUCH or CRAWL.
- jump pressed while grounded (or within coyote time, or buffered): JUMP. Releasing jump early cuts upward speed by `jumpCutMultiplier`.
- vy < 0 and not grounded: FALL. Grounded after air: LAND (duration scaled by fall height). Fall height above `stumbleFallHeight` triggers stumble (long LAND). Above `deathFallHeight`: DEAD.
- HANG: reachable when a ledge is detected within `ledgeReach` while in JUMP or FALL, and `climb` held. CLIMB follows HANG, locked animation, ends in IDLE on top.
- PUSH/PULL: interact held next to a Box. Speed is `pushSpeed` or `pullSpeed`. Player cannot jump while pushing or pulling.
- DEAD: input ignored, emits `player:died`, CheckpointSystem handles respawn.
Each state class implements: `enter(player, prevState)`, `update(player, dt, input)` returning next state or null, `exit(player, nextState)`, and `colliderHeight`, `noiseLevel` (0..1), `animationPose` (string key).

## 9. EVENTBUS: NAMES AND PAYLOADS
EventBus API: `on(name, fn) -> unsubscribeFn`, `once(name, fn)`, `off(name, fn)`, `emit(name, payload)`. Event names are `domain:action` in camelCase. Payloads are plain objects. Do NOT create new event names without adding them here.

| Event | Payload | Emitted by |
|---|---|---|
| `game:started` | `{}` | Game |
| `game:paused` / `game:resumed` | `{}` | Game |
| `level:loaded` | `{ id }` | LevelManager |
| `level:completed` | `{ id, nextId }` | LevelManager |
| `level:reset` | `{ id }` | LevelManager |
| `zone:entered` | `{ zoneId }` | LevelManager |
| `player:stateChanged` | `{ from, to }` | Player |
| `player:noise` | `{ level, position:{x,y}, surface }` | Player |
| `player:landed` | `{ fallHeight, surface }` | Player |
| `player:facingChanged` | `{ facing }` (1 or -1) | Player |
| `player:hidden` | `{ hidden }` (true when in shadow/cover) | VisionSystem |
| `player:detected` | `{ by }` (entity id) | Enemy |
| `player:died` | `{ cause }` (fall, caught, crushed) | Player or enemy |
| `player:respawned` | `{ checkpointId }` | CheckpointSystem |
| `checkpoint:reached` | `{ id, position:{x,y} }` | CheckpointSystem |
| `noise:emitted` | `{ level, radius, position:{x,y}, source }` | NoiseSystem |
| `enemy:stateChanged` | `{ id, from, to }` | Enemy |
| `enemy:alerted` | `{ id, position:{x,y} }` | Enemy |
| `prop:interacted` | `{ id, type, action }` | Prop |
| `prop:broken` | `{ id }` | FragilePlank |
| `lever:toggled` | `{ id, on }` | Lever |
| `door:changed` | `{ id, open }` | Door |
| `companion:found` | `{ id }` | Kiko |
| `audio:play` | `{ id, loop?, volume? }` | any |
| `audio:stop` | `{ id }` | any |
| `fx:fade` | `{ to, duration }` (to: 'black' or 'clear') | CheckpointSystem |
| `debug:toggled` | `{ visible }` | DebugPanel |

## 10. PUBLIC INTERFACES
```js
// Game services, available as game.* inside systems and entities
game = { events, config, input, renderer, camera, scene, physics, noise, vision,
         checkpoints, audio, lighting, level, player, time }  // time: {dt, elapsed}

class System {
  constructor() {}
  init(game) {}          // called once
  update(dt) {}          // fixed step
  dispose() {}
}

class Entity {
  constructor(config)    // config from level data
  id; type;              // string id, string type (from registry)
  position;              // THREE.Vector3, z usually 0
  velocity;              // THREE.Vector2
  bounds;                // { halfWidth, halfHeight, offsetY }
  init(game) {}
  update(dt) {}
  render(alpha) {}       // interpolation, 0..1
  dispose() {}
}

// PhysicsSystem
physics.register(entity, { solid, dynamic, layer })
physics.unregister(entity)
physics.move(entity, dx, dy) -> { grounded, hitLeft, hitRight, hitCeiling, surface }
physics.raycast(origin, dir, maxDist, layerMask) -> { hit, point, normal, entity } | null
physics.overlap(box, layerMask) -> Entity[]
physics.isHeadroomFree(entity, newHeight) -> boolean

// VisionSystem
vision.canSee(observer, target, { distance, angleDeg, facing }) -> boolean
vision.isInShadow(position) -> boolean

// PlayerRig joint API (CutoutRig exposes it; PlayerAnimator drives it)
rig.joints = {
  root, hips, torso, neck, head,
  shoulderNear, elbowNear, handNear, shoulderFar, elbowFar, handFar,
  hipNear, kneeNear, footNear, hipFar, kneeFar, footFar
}
rig.setFacing(dir)               // 1 or -1, animates turn
rig.setExpression(name)          // see FaceController
rig.setPoseVariant(name | null)  // e.g. 'crawl', 'hang', 'push'
rig.setSpringTargets(velocity)   // feeds hair and jacket springs
rig.update(dt)

// FaceController expressions
['neutral','blank','scared','surprised','panting','sad','eyes_closed','look_away']
```

## 11. CHARACTER RIG (cut-out 2.5D)
- Anya is built from transparent PNG parts as PlaneGeometry meshes in a joint hierarchy inside the 3D scene. No GLB.
- Parts are described in `public/assets/characters/anya/anya_parts.json`: for each part `{ name, file, size:[w,h], pivot:[x,y], parent, z, order }`. Missing PNGs fall back to flat colored placeholder shapes.
- Lighting: parts use albedo plus optional normal map, alphaTest 0.5, fog compatible. Shadows use `customDepthMaterial` with alpha so the shadow follows the silhouette. A soft contact shadow sits under the feet.
- Near-side limbs are in front of the body (+z offset), far-side limbs behind (-z offset).
- Pose variants swap part sets for hard poses (crawl, hang, push).
- Spring bones: hair_back, hair_stray, jacket_hem_front, jacket_hem_back.

## 12. REGISTRY FORMAT (`src/registry/*.js`)
Each registry exports a plain object mapping a string id to a factory:
```js
export const enemies = {
  guard_dog: { create: (config) => new GuardDog(config), assets: ['guard_dog'] },
};
```
Adding content means: add the file and add one line to the matching registry.

`registry/surfaces.js` entries: `{ id, noiseMultiplier, footstepSfx }`
- dry_leaves 1.5, mud 0.5, metal 1.8, wood_rotten 1.0, stone 1.0, grass 0.7.

## 13. LEVEL DATA FORMAT (`src/levels/data/*.json`)
```json
{
  "id": "level01",
  "name": "Jejak di Balik Pagar",
  "music": "forest_night",
  "bounds": { "minX": 0, "maxX": 400, "minY": -20, "maxY": 40 },
  "fog": { "color": "#1c2530", "density": 0.035 },
  "lights": [
    { "type": "key", "position": [-8, 12, 6], "intensity": 1.6 },
    { "type": "lamp", "position": [40, 4, 0], "intensity": 1.2, "flicker": true }
  ],
  "zones": [
    { "id": "z1_forest", "startX": 0, "endX": 60, "surface": "dry_leaves" }
  ],
  "platforms": [
    { "x": 0, "y": 0, "w": 30, "h": 2, "surface": "dry_leaves" }
  ],
  "props": [
    { "id": "box_1", "type": "box", "x": 20, "y": 2 },
    { "id": "bridge_1", "type": "fragile_plank", "x": 80, "y": 4, "count": 8, "spacing": 1.0 }
  ],
  "enemies": [
    { "id": "dog_1", "type": "guard_dog", "x": 120, "y": 2, "patrol": [110, 140] }
  ],
  "checkpoints": [
    { "id": "cp_z1", "x": 2, "y": 2 }
  ],
  "layers": [
    { "z": 3, "kind": "foreground_silhouettes", "density": 0.3 },
    { "z": -4, "kind": "mid_background" }
  ],
  "playerStart": { "x": 2, "y": 2 },
  "exit": { "x": 395, "y": 2, "next": "level02" }
}
```
Rule: unknown fields are ignored with a warning, missing optional fields use defaults, invalid data never crashes the game.

## 14. LEVEL 1 STRUCTURE (for reference, details live in level01.json)
Zones: 1 Hutan Rumah (walk, run, jump) / 2 Lereng Berkabut (crouch, noise system, first insects) / 3 Pagar dan Peternakan Tua (push box, climb, guard dog) / 4 Lorong Sempit (crawl, insect swarm blocks corridor) / 5 Balok dan Jembatan Rapuh (precise jumps, fragile bridge) / 6 Lorong Gedung (hide in shadow, building guard with flashlight) / 7 Gudang dan Kandang (all mechanics, find Kiko, collar with key, door to Level 2).
Story is told only through environment: no dialogue, no text. Companion: Kiko (shiba inu). Antagonist: Mr X is never clearly seen.

## 15. ENEMY BEHAVIOR (state names are fixed)
- GuardDog: PATROL, SUSPICIOUS, CHASE, SEARCH. Hears noise within `hearingRadius * noiseLevel`. Faster than Anya when chasing. Cannot climb walls above 1.2 m.
- BuildingGuard: PATROL, ALERT, CHASE, SEARCH. Flashlight view cone, goes to last known position, searches `searchTime`, then returns to patrol.
- InsectSwarm: IDLE, ATTRACTED, DISPERSE. Reacts to noise and light, slows the player, does not kill.
- Enemies must read noise ONLY via `noise:emitted` and sight ONLY via `VisionSystem`.

## 16. DEBUG PANEL
Hidden by default, toggled with F1. Shows current player state, noise level, and sliders for every Config value. Debug info lives only in the panel, never as a HUD.

## 17. OUTPUT FORMAT FOR ANY AI WRITING A MODULE
1. Complete code of the requested file(s), no placeholders or TODO.
2. `CONFIG ADDITIONS`: the exact snippet to add to Config.js (if any).
3. `NEW EVENTS`: table rows in the format of section 9 (if any).
4. `REQUIRED CHANGES ELSEWHERE`: list of other files that need edits (do not edit them).
5. `QUICK TEST`: at most 5 steps to verify the module works.
6. `OPEN QUESTIONS`: anything ambiguous.

## 18. MODULE OWNERSHIP (suggested split, update as needed)
| Module | Writer | Reviewer |
|---|---|---|
| core/ (Game, Renderer, Camera, Input, EventBus, Loader, Config) | Gemini (assembly) | Architect |
| PlayerStates, Player | Qwen | DeepSeek |
| PhysicsSystem | DeepSeek | Qwen |
| NoiseSystem, VisionSystem | Qwen | DeepSeek |
| CutoutRig, FaceController, PlayerAnimator | DeepSeek | Qwen |
| Props (Box, FragilePlank, Beam, Lever, Door) | Qwen | DeepSeek |
| Enemies | DeepSeek | Qwen |
| LevelBuilder, LevelManager | Qwen | DeepSeek |
| fx/, LightingSystem | Gemini | Architect |
Integration, running the preview, and fixing integration errors always happen in Gemini AI Studio.

## 19. DEFINITION OF DONE (per module)
- Runs without console errors in the preview.
- Uses only Config values, EventBus events from section 9, and interfaces from section 10.
- Passes its QUICK TEST.
- Committed to GitHub with message `feat(<module>): <summary>`.

## 20. CHANGE LOG
- v1.0: initial contract (stack, structure, events, interfaces, config defaults, level format, state machine, cut-out rig).
- v1.1: tambah bagian `character3d (jalur B)`.
- v1.2: tambah aturan pengecualian perbaikan galat kompilasi shader / runtime pada `src/character3d/`.

---

## character3d (jalur B)

Aturan umum
- Satuan meter. Sumbu Y ke atas. Anya menghadap +Z. Titik asal di tengah telapak kaki (sol = y 0).
- Maksimal 300 baris per file. Tiap file murni: tanpa state global, mengembalikan data baru.
- Semua angka berasal dari anyaSpec.ts. Dilarang menulis angka ukuran di file lain.
- Anggaran render: maksimal 10 draw call, outline digabung jadi satu mesh.
- Pengecualian perbaikan galat: Gemini boleh mengubah berkas di `src/character3d/` HANYA untuk memperbaiki galat kompilasi shader atau galat runtime yang terbukti muncul di preview/GPU. Perubahan harus sekecil mungkin, dan laporan wajib menyebut berkas, baris yang berubah, dan alasannya. Berkas hasil perbaikan itu menjadi versi acuan; DeepSeek wajib menerima isi berkas dari repo, bukan dari jawabannya sendiri.

Antarmuka
- sdf.ts: type Vec3 = [number, number, number]; type SdfFn = (p: Vec3) => number (negatif = di dalam).
  Ekspor: sphere, ellipsoid, cone(a, b, ra, rb), roundBox, smin(a, b, k), smax(a, b, k).
- surfaceNets.ts: surfaceNets(f: SdfFn, min: Vec3, max: Vec3, cell: number): MeshData
  MeshData = { positions: Float32Array; normals: Float32Array; indices: Uint32Array }
  Normal dari gradien medan. Mesh harus tertutup (watertight).
- weldSmooth.ts: weld(m: MeshData, tol: number): MeshData
  outlineNormals(m: MeshData): Float32Array (normal halus per posisi, tanpa memecah di tepi keras)
- headSdf.ts: buildHeadField(): SdfFn dan HEAD_BOUNDS: { min: Vec3; max: Vec3 }
- faceTexture.ts: drawFace(size: number): HTMLCanvasElement; faceUV(p: Vec3): [number, number]
- toonMaterial.ts: createToonMaterial(opts: { color; shadow; map?; steps? })
- outline.ts: createOutline(m: MeshData, n: Float32Array, thickness: number, color: number)

Kriteria lulus Fase 1 (kepala)
- Tinggi kepala dari dagu sampai puncak rambut = 0,272 m (toleransi 0,003).
- Tidak ada celah antara dagu dan kerah: jarak dagu ke kerah >= 0,012 m, dengan leher terlihat.
- Outline tipis, cokelat tua, menyelimuti kepala secara konsisten di semua sudut.
- Tidak ada garis di dahi di luar helai rambut yang disengaja.
