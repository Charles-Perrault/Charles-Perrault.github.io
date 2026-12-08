export const variants=Object.freeze({'2x3x3':'2×3×3','2x2x3':'2×2×3','2x2x2':'2×2×2'});

// The archived cuts are all on the negative side of the same 3^3 lattice.
// Cell indices are -1, 0, 1, increasing along each of the three axes.
export function keepCell(x,y,z,mode){
  if(!Object.hasOwn(variants,mode))return false;
  return z>=0 && (mode==='2x3x3'||x>=0) && (mode!=='2x2x2'||y>=0);
}
