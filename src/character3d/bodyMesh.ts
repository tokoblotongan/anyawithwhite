import type { MeshData } from './surfaceNets';
import { surfaceNetsFast } from './surfaceNetsFast';
import { weld, outlineNormals } from './weldSmooth';
import { boundSdf } from './sdfBound';
import { ANYA } from './anyaSpec';
import { buildJacketField, JACKET_BOUNDS } from './jacketSdf';
import { buildHandField, HAND_BOUNDS } from './handSdf';
import { buildTrousersField, TROUSERS_BOUNDS, buildBootsField, BOOTS_BOUNDS } from './legsSdf';
import { mergeMeshData, mergeNormals } from './meshMerge';

export function buildBodyParts(opts?: { cellScale?: number }): {
  parts: { name: 'jacket' | 'trousers' | 'boots' | 'hands'; data: MeshData; outlineNormals: Float32Array; color: number; shadow: number }[];
  outlineData: MeshData;
  outlineNormals: Float32Array;
} {
  const scale = opts?.cellScale ?? 1;
  const B = ANYA.body;
  const P = ANYA.palette;

  function buildPart(
    field: (p: [number, number, number]) => number,
    bounds: { min: [number, number, number]; max: [number, number, number] },
    cell: number
  ): { data: MeshData; on: Float32Array } {
    const raw = surfaceNetsFast(field, bounds.min, bounds.max, cell * scale);
    const data = weld(raw, 1e-5);
    const on = outlineNormals(data);
    return { data, on };
  }

  const jacket = buildPart(
    boundSdf(buildJacketField(), 0, 0.75, 0, 0.35, 0.1),
    JACKET_BOUNDS,
    B.jacket.cell
  );
  const hands = buildPart(
    boundSdf(buildHandField(), 0, 0.6, 0, 0.2, 0.1),
    HAND_BOUNDS,
    B.hand.cell
  );
  const trousers = buildPart(
    boundSdf(buildTrousersField(), 0, 0.5, 0, 0.3, 0.1),
    TROUSERS_BOUNDS,
    B.legs.cell
  );
  const boots = buildPart(
    boundSdf(buildBootsField(), 0, 0.13, 0, 0.25, 0.1),
    BOOTS_BOUNDS,
    B.boots.cell
  );

  const parts = [
    { name: 'jacket' as const, data: jacket.data, outlineNormals: jacket.on, color: P.jacket, shadow: P.jacketShadow },
    { name: 'trousers' as const, data: trousers.data, outlineNormals: trousers.on, color: P.trousers, shadow: P.trousersShadow },
    { name: 'boots' as const, data: boots.data, outlineNormals: boots.on, color: P.boots, shadow: P.bootsShadow },
    { name: 'hands' as const, data: hands.data, outlineNormals: hands.on, color: P.skin, shadow: P.skinShadow },
  ];

  const outlineData = mergeMeshData(parts.map(p => p.data));
  const outlineNormalsMerged = mergeNormals(parts.map(p => p.outlineNormals));

  return { parts, outlineData, outlineNormals: outlineNormalsMerged };
}
