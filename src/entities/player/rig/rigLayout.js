/**
 * Pure joint & part layout solver (no THREE dependency).
 * Resolves each manifest part's pivot position in world space (meters, +X right,
 * +Y up) with the character's feet resting at y = 0.
 */

/**
 * Compute world-space positions (in meters) for all parts and joints.
 * @param {object} manifest Parsed anya_parts.json
 * @param {number} [pixelsPerMeter=1037]
 * @param {number} [zSpacing=0.01]
 * @returns {{ parts: Record<string, {x:number,y:number,z:number,localX:number,localY:number,localZ:number,parentPart:string|null}>, joints: Record<string, {x:number,y:number,z:number}> }}
 */
export function computeJointLayout(manifest, pixelsPerMeter = 1037, zSpacing = 0.01) {
  const ppm = pixelsPerMeter || 1037;
  const partsByName = new Map();
  for (const p of manifest.parts || []) {
    partsByName.set(p.name, p);
  }

  const jointToPart = {};
  for (const [jName, def] of Object.entries(manifest.joints || {})) {
    if (jName !== 'root' && def?.part) {
      jointToPart[jName] = def.part;
    }
  }

  const resolved = {};
  const visiting = new Set();

  function resolvePart(name) {
    if (resolved[name]) return resolved[name];
    const part = partsByName.get(name);
    if (!part) return null;

    if (visiting.has(name)) {
      return { x: 0, y: 0, z: 0, localX: 0, localY: 0, localZ: 0, parentPart: null };
    }
    visiting.add(name);

    let parentName = part.parent || null;
    if (parentName && parentName !== 'root' && !partsByName.has(parentName)) {
      parentName = jointToPart[parentName] || null;
    }
    if (parentName === name) parentName = null;

    const parentPos = (parentName && parentName !== 'root')
      ? (resolvePart(parentName) || { x: 0, y: 0, z: 0 })
      : { x: 0, y: 0, z: 0 };

    const [px = 0, py = 0] = part.position || [0, 0];
    const localX = px / ppm;
    const localY = py / ppm;
    const worldZ = (part.z || 0) * zSpacing;
    const localZ = worldZ - (parentPos.z || 0);

    const out = {
      x: parentPos.x + localX,
      y: parentPos.y + localY,
      z: worldZ,
      localX,
      localY,
      localZ,
      parentPart: (parentName && parentName !== 'root') ? parentName : null,
    };
    resolved[name] = out;
    visiting.delete(name);
    return out;
  }

  for (const p of manifest.parts || []) {
    resolvePart(p.name);
  }

  const joints = { root: { x: 0, y: 0, z: 0 } };
  for (const [jName, def] of Object.entries(manifest.joints || {})) {
    if (jName === 'root') {
      joints.root = { x: 0, y: 0, z: 0 };
      continue;
    }
    const base = resolved[def?.part] || { x: 0, y: 0, z: 0 };
    const [ox = 0, oy = 0] = def?.offset || [0, 0];
    joints[jName] = {
      x: base.x + ox / ppm,
      y: base.y + oy / ppm,
      z: base.z,
    };
  }

  return { parts: resolved, joints };
}
