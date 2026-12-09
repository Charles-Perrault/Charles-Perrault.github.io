// Closed-form canonical Catalan polyhedral half-space constructors for Batch 2:
// - 12-color Rhombic Dodecahedron (dual of cuboctahedron): integer normals perm(±1, ±1, 0)
// - 24-color Tetrakis Hexahedron (dual of truncated octahedron): integer normals perm(±2, ±1, 0)
// Zero upstream vertex arrays or face tables are copied or redistributed.

import { buildConvexHalfspacePolyhedron } from './math3d.mjs';

// 12-face Rhombic Dodecahedron: `dot(p, rawNorm) <= R`
export function buildRhombicDodecahedronShell(R = 0.7) {
  const halfspaces = [
    { rawNorm: [ 1,  0,  1], rawRhs: R, color: 'C80000' }, // Red
    { rawNorm: [ 0, -1,  1], rawRhs: R, color: '0000D8' }, // LightBlue
    { rawNorm: [-1,  0,  1], rawRhs: R, color: '00A600' }, // LightGreen
    { rawNorm: [ 0,  1,  1], rawRhs: R, color: 'FFFFFF' }, // White
    { rawNorm: [ 1,  1,  0], rawRhs: R, color: 'FF0080' }, // LightViolet
    { rawNorm: [ 1, -1,  0], rawRhs: R, color: 'BF8040' }, // Brown
    { rawNorm: [-1, -1,  0], rawRhs: R, color: '800040' }, // DarkViolet
    { rawNorm: [-1,  1,  0], rawRhs: R, color: '808000' }, // Olive
    { rawNorm: [ 1,  0, -1], rawRhs: R, color: '005600' }, // DarkGreen
    { rawNorm: [ 0, -1, -1], rawRhs: R, color: 'FFFF00' }, // Yellow
    { rawNorm: [-1,  0, -1], rawRhs: R, color: 'FF800A' }, // Orange
    { rawNorm: [ 0,  1, -1], rawRhs: R, color: '000078' }, // DarkBlue
  ];
  return buildConvexHalfspacePolyhedron(halfspaces, R * 2.2);
}

// 24-face Tetrakis Hexahedron: `dot(p, rawNorm) <= 3 * K`
export function buildTetrakisHexahedronShell(K = 0.425) {
  const rawRhs = 3 * K;
  const halfspaces = [
    // +Z pyramid
    { rawNorm: [ 0,  1,  2], rawRhs, color: 'F0F0F0' }, // White
    { rawNorm: [-1,  0,  2], rawRhs, color: 'C0C0C0' }, // Silver
    { rawNorm: [ 0, -1,  2], rawRhs, color: '808080' }, // Gray
    { rawNorm: [ 1,  0,  2], rawRhs, color: '202020' }, // Black
    // -Z pyramid
    { rawNorm: [ 1,  0, -2], rawRhs, color: 'FF0000' }, // Red
    { rawNorm: [ 0, -1, -2], rawRhs, color: '800000' }, // Brown
    { rawNorm: [-1,  0, -2], rawRhs, color: 'FF7F50' }, // Coral
    { rawNorm: [ 0,  1, -2], rawRhs, color: 'CD5C5C' }, // Indian
    // +X pyramid
    { rawNorm: [ 2,  0,  1], rawRhs, color: '00FF00' }, // Lime
    { rawNorm: [ 2, -1,  0], rawRhs, color: '008000' }, // Green
    { rawNorm: [ 2,  0, -1], rawRhs, color: '006400' }, // DarkGreen
    { rawNorm: [ 2,  1,  0], rawRhs, color: 'ADFF2F' }, // GreenYellow
    // -X pyramid
    { rawNorm: [-2,  1,  0], rawRhs, color: '00FFFF' }, // Cyan
    { rawNorm: [-2,  0, -1], rawRhs, color: '008080' }, // Teal
    { rawNorm: [-2, -1,  0], rawRhs, color: '0000FF' }, // Blue
    { rawNorm: [-2,  0,  1], rawRhs, color: '000080' }, // Navy
    // +Y pyramid
    { rawNorm: [ 1,  2,  0], rawRhs, color: 'FFFF00' }, // Yellow
    { rawNorm: [ 0,  2, -1], rawRhs, color: '808000' }, // Olive
    { rawNorm: [-1,  2,  0], rawRhs, color: 'FF6000' }, // Orange
    { rawNorm: [ 0,  2,  1], rawRhs, color: 'DDBB20' }, // Golden
    // -Y pyramid
    { rawNorm: [ 0, -2,  1], rawRhs, color: 'FF00FF' }, // Fuchsia
    { rawNorm: [-1, -2,  0], rawRhs, color: '800080' }, // Purple
    { rawNorm: [ 0, -2, -1], rawRhs, color: 'FF69B4' }, // Pink
    { rawNorm: [ 1, -2,  0], rawRhs, color: 'DB7093' }, // Pale
  ];
  return buildConvexHalfspacePolyhedron(halfspaces, K * 2.5);
}
