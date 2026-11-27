// Plain Node, no dependencies. Run: node tests/rig-layout.test.js
import fs from 'node:fs';
import { computeJointLayout } from '../src/entities/player/rig/rigLayout.js';
import { Config } from '../src/core/Config.js';

let passed = 0;
let failed = 0;
function check(name, cond) {
  if (cond) {
    passed++;
    console.log(`PASS ${name}`);
  } else {
    failed++;
    console.log(`FAIL ${name}`);
  }
}

const manifest = JSON.parse(
  fs.readFileSync(new URL('../public/assets/characters/anya/anya_parts.json', import.meta.url), 'utf8')
);
const ppm = Config.rig.pixelsPerMeter;
const zSpacing = Config.rig.zSpacing;
const layout = computeJointLayout(manifest, ppm, zSpacing);

const byName = new Map(manifest.parts.map((p) => [p.name, p]));

// 1. Feet sit at y ≈ 0 (bottom of boot_near / boot_far)
{
  const bootNearDef = byName.get('boot_near');
  const bootFarDef = byName.get('boot_far');
  const bootNearPos = layout.parts.boot_near;
  const bootFarPos = layout.parts.boot_far;
  const bootNearBottom = bootNearPos.y - (bootNearDef.pivot[1] / ppm);
  const bootFarBottom = bootFarPos.y - (bootFarDef.pivot[1] / ppm);
  check(
    'feet at y approx 0',
    Math.abs(bootNearBottom) < 0.01 && Math.abs(bootFarBottom) < 0.01
  );
}

// 2. Top of head between 1.28 and 1.42 m
{
  const headDef = byName.get('head_base');
  const headPos = layout.parts.head_base;
  const headTopY = headPos.y + ((headDef.size[1] - headDef.pivot[1]) / ppm);
  check(
    'top of head between 1.28 and 1.42 m',
    headTopY >= 1.28 && headTopY <= 1.42
  );
}

// 3. Near-side shoulders in front (z greater) of far-side ones
{
  const sNear = layout.joints.shoulderNear;
  const sFar = layout.joints.shoulderFar;
  check('shoulderNear in front of shoulderFar', sNear.z > sFar.z);
}

// 4. Hands hang below shoulders in the A-pose
{
  const j = layout.joints;
  check(
    'hands hang below shoulders',
    j.handNear.y < j.shoulderNear.y && j.handFar.y < j.shoulderFar.y
  );
}

// 5. Head above neck above torso above hips
{
  const j = layout.joints;
  check(
    'head > neck > torso > hips',
    j.head.y > j.neck.y && j.neck.y > j.torso.y && j.torso.y > j.hips.y
  );
}

// 6. All manifest parts have finite x, y, z positions
{
  const allParts = manifest.parts.map((p) => layout.parts[p.name]);
  const allFinite =
    allParts.length === manifest.parts.length &&
    allParts.every((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z));
  check(`all ${manifest.parts.length} parts have finite positions`, allFinite);
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
