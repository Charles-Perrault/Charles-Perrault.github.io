// Verified kernel words for corners, edges, wings, and centers.
export const wingSwapSeed=Array.from({length:6},()=>[5,0,2,1,5,5,0,3,1]).flat();
export const seeds=[
  [5, 2, 4, 4, 3, 1, 0, 4, 1, 5, 0, 2, 5, 5, 3, 4, 4, 0, 5, 1],
  Array.from({length:14},()=>[0, 3, 0, 2, 4, 1, 3, 0]).flat(),
  null, // Wings use a verified double swap instead.
  Array.from({length:4},()=>[5, 3, 3, 0, 2, 1, 2, 5]).flat(),
];
