import { buildConvexHalfspacePolyhedron } from '../shared/math3d.mjs';

// 24-face Triakis Octahedron: `dot(p, rawNorm) <= (1 + sqrt(2)) * W`
export function buildTriakisOctahedronShell(W = 0.75) {
  const S = 1 + Math.sqrt(2);
  const rawRhs = S * W;

  const halfspaces = [
    // (-X, -Y, +Z) octant pyramid
    { rawNorm: [-S, -S,  1], rawRhs, color: '000080' }, // Navy
    { rawNorm: [-1, -S,  S], rawRhs, color: '0000FF' }, // Blue
    { rawNorm: [-S, -1,  S], rawRhs, color: '008080' }, // Teal
    // (+X, -Y, +Z) octant pyramid
    { rawNorm: [ 1, -S,  S], rawRhs, color: 'FF6000' }, // Orange
    { rawNorm: [ S, -S,  1], rawRhs, color: 'DDBB20' }, // Golden
    { rawNorm: [ S, -1,  S], rawRhs, color: 'FFFF00' }, // Yellow
    // (+X, +Y, +Z) octant pyramid
    { rawNorm: [ S,  1,  S], rawRhs, color: 'FF7F50' }, // Coral
    { rawNorm: [ S,  S,  1], rawRhs, color: 'FF0000' }, // Red
    { rawNorm: [ 1,  S,  S], rawRhs, color: '800000' }, // Brown
    // (-X, +Y, +Z) octant pyramid
    { rawNorm: [-1,  S,  S], rawRhs, color: 'C0C0C0' }, // Silver
    { rawNorm: [-S,  S,  1], rawRhs, color: '202020' }, // Black
    { rawNorm: [-S,  1,  S], rawRhs, color: 'F0F0F0' }, // White
    // (-X, -Y, -Z) octant pyramid
    { rawNorm: [-1, -S, -S], rawRhs, color: 'D07090' }, // Pale
    { rawNorm: [-S, -S, -1], rawRhs, color: 'CD5C5C' }, // Indian
    { rawNorm: [-S, -1, -S], rawRhs, color: 'F0E68C' }, // Khaki
    // (+X, -Y, -Z) octant pyramid
    { rawNorm: [ S, -1, -S], rawRhs, color: '79CDCD' }, // Slate
    { rawNorm: [ S, -S, -1], rawRhs, color: '00FFFF' }, // Cyan
    { rawNorm: [ 1, -S, -S], rawRhs, color: '8A2BE2' }, // Violet
    // (+X, +Y, -Z) octant pyramid
    { rawNorm: [ 1,  S, -S], rawRhs, color: '00FF00' }, // Lime
    { rawNorm: [ S,  S, -1], rawRhs, color: '808000' }, // Olive
    { rawNorm: [ S,  1, -S], rawRhs, color: '008000' }, // Green
    // (-X, +Y, -Z) octant pyramid
    { rawNorm: [-S,  1, -S], rawRhs, color: '800080' }, // Purple
    { rawNorm: [-1,  S, -S], rawRhs, color: 'DA70D6' }, // Orchid
    { rawNorm: [-S,  S, -1], rawRhs, color: 'FF69B4' }, // Pink
  ];
  return buildConvexHalfspacePolyhedron(halfspaces, W * 2.0);
}
