# Anya — 2.5D Movement Playground

A modular Three.js character movement prototype for a 2.5D side-scrolling stealth-platformer. Focuses on weighty locomotion, procedural spring-driven animation, custom kinematic AABB/slope physics, atmospheric lighting, and a hidden live-tuning debug panel.

## Install

```bash
npm install
```

## Run

```bash
npm run dev
```

Build for production:

```bash
npm run build
```

## Controls

- **A / D** or **Left / Right**: Walk
- **Shift** (hold while moving): Run
- **S / Down**: Crouch (hold while moving to Crawl)
- **Space**: Jump (hold longer for higher jump)
- **W / Up**: Climb a ledge while hanging
- **E**: Grab, push, or pull a movable box
- **F1**: Toggle the hidden Debug Panel
- **R**: Reset player to the start

## Where to Tune Values

All gameplay, physics, animation, camera, lighting, fog, post-processing, and arena layout parameters live in **`src/core/Config.js`**, organized into sections:

- `Config.player` — Speeds, acceleration/deceleration, skid, jump velocity/cut, coyote time, jump buffer, collider heights, ledge reach, push/pull speeds, state noise levels.
- `Config.physics` — Fixed timestep frequency (`60 Hz`), gravity, terminal fall velocity, slope snapping.
- `Config.animation` — Damped spring stiffness and damping for joints, jacket hem, hair stray strand, breathing, panting, and squash/stretch.
- `Config.camera` — Field of view (`25°`), distance, vertical offset, look-ahead, and damping.
- `Config.light` — Ambient, hemisphere, directional key shadow caster, and flickering lamp pool.
- `Config.fog` — `FogExp2` color and density.
- `Config.postProcessing` — Bloom, vignette, film grain, cool color grading, and dithering.
- `Config.arena` — Coordinates and dimensions for every test obstacle, fragile plank timings, and respawn fade duration.

You can also adjust values live while playing by pressing **F1**.
