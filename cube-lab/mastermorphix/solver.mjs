import { Cube } from '../cube.mjs';
import { solveSmallCube } from '../small-cube-solver.mjs';
import { formatTurn, parseMoves } from '../cube.mjs';
import { PictureState } from '../cube-display.mjs';
import { finishPicture } from '../picture-solver.mjs';


// Each repeated word fixes all 3x3 corners and edges while turning centers.
// Search combinations by face-turn count rather than correcting each center alone.
const relators = [["200000","U2 B' F' U F B",2],
  ["020101","R2 B D",9],
  ["000200","F B D B' F' D2",2],
  ["011200","D2 F R",9],
  ["020000","R B' F' R2 F B",2],
  ["320003","B' U' R2",9],
  ["230003","R' B' U2",9],
  ["000112","L D B2",9],
  ["301000","R' U R F'",7],
  ["012100","D F2 R",9],
  ["020020","D2 L' B2 D2 R' U2 F2",2],
  ["302030","U' L' F2",9],
  ["030100","F' D' F R",7],
  ["110002","U B2 R",9],
  ["022022","B L R F",6],
  ["101020","U F L2",9],
  ["002000","D F2 D' U' F U",2],
  ["203030","L' F' U2",9],
  ["112000","R F2 U",9],
  ["000022","U D' B2 U' D L2",3],
  ["000130","F D' F' L",7],
  ["000002","B2 R L B' R' L'",2],
  ["030203","D2 B' R'",9],
  ["013211","R' L' B2 D2 F B",3],
  ["010201","R B D2",9],
  ["303000","R2 U2 R' L F R' L' U'",3],
  ["300010","F' U F L'",7],
  ["000211","D2 B L",9],
  ["000020","D' U' L' U D L2",2],
  ["000332","L' B2 D'",9],
  ["000101","F B2 D2 B' D2 B2 D' F'",3],
  ["001010","L' B2 R2 F' R2 B2",3],
  ["013000","U' F U R'",7],
  ["303020","L2 F' U'",9],
  ["202202","U' L R F' B' L' R' D'",2],
  ["002110","L F2 D",9],
  ["220220","R L D' U'",6],
  ["121323","D U' F' B R2 L2",3],
  ["002330","F2 L' D'",9],
  ["003030","U' L U F",7],
  ["013233","B L2 D2 L' R' F",3],
  ["032300","F2 D' R'",9],
  ["003010","F R' F D2 L' D2 F' R",3],
  ["000310","B L' B' D",7],
  ["300023","L2 U' B'",9],
  ["000303","F2 D F2 U2 B U2",3],
  ["200200","R2 U2 R2 B2 D2 B2",3],
  ["002002","B' F' R2 U2",6],
  ["202000","L F2 L' R' U2 R",3],
  ["000323","B' D' L2",9],
  ["003320","D' F' L2",9],
  ["000121","L2 D B",9],
  ["233211","D2 U2 L' R F B'",3],
  ["021100","F R2 D",9],
  ["001300","L F' L' D",7],
  ["300001","L B' L' U",7],
  ["010300","R' B D B'",7],
  ["211000","U2 R F",9],
  ["033200","F' D2 R'",9],
  ["001100","D' R' F' R",7],
  ["120001","B R2 U",9],
  ["121000","R2 F U",9],
  ["033000","R2 F2 R F2 R2 F",3],
  ["323000","U' F' R2",9],
  ["020200","B' D2 B F R2 F'",3],
  ["200011","U2 L B",9],
  ["020002","D' B2 U D R2 U'",3],
  ["010102","R B2 D",9],
  ["020303","D R' L D' B R' D L'",3],
  ["201010","U2 F L",9],
  ["300032","B2 L' U'",9],
  ["330002","B2 U' R'",9],
  ["332000","U' F2 R'",9],
  ["100030","U' B' L B",7],
  ["103000","U' R F R'",7],
  ["210001","R U2 B",9],
  ["002200","F2 R' L' D2 R L",3],
  ["300030","B' L B U",7],
  ["001120","L2 F D",9],
  ["001210","D2 L F",9],
  ["102010","F2 L U",9],
  ["030003","R B2 R2 B R2 B2",3],
  ["100012","L B2 U",9],
  ["031000","U R U' F'",7],
  ["200033","L' U2 B'",9],
  ["233000","U2 F' R'",9],
  ["000301","B' R' D R",7],
  ["001030","U' L U F'",7],
  ["003230","F' L' D2",9],
  ["000233","D2 L' B'",9],
  ["101000","B2 U' B2 D2 F' D2",3],
  ["100010","U2 L' U2 L2 U' L2",3],
  ["000220","B F L2 B' F' D2",3],
  ["000033","L D B D'",7],
  ["323121","B' R2 L2 D' U F",3],
  ["030300","F R F' D",7],
  ["023300","D' R2 F'",9],
  ["100021","U L2 B",9],
  ["200020","F2 B' L2 B F U2 F",3],
  ["030302","D' B2 R'",9],
  ["010001","U' R' U B'",7],
  ["110132","R B2 R2 D' U' L",3],
  ["312110","U F2 D2 R' L' D",3],
  ["133133","F B L D' U' R",3],
  ["211031","R B' F' R2 U2 L",3],
  ["002020","D U L2 D' U' F2",3],
  ["100001","R' B' R U'",7],
  ["022000","U F2 D' U' R2 D",3],
  ["310000","U B R' B'",7],
  ["330000","B' U B R",7],
  ["110000","U' R2 U2 R' U2 R2",3],
  ["130000","F' R F U'",7],
  ["010100","F' D' F R'",7],
  ["000103","R B R' D'",7],
  ["011000","L2 F' L2 U B2 R' B2 U'",3],
  ["220000","B' F' U2 F B R2",3],
  ["000202","D2 R' L B2 R L'",3],
  ["300003","L B L' U",7],
  ["000031","U L U' B'",7],
  ["200002","L' B2 L R U2 R'",3],
  ["000110","L2 D' L2 D2 L' D2",3],
  ["010003","R' U B U'",7],
  ["000013","U L' U' B",7],
  ["000011","L' D B' D'",7],
  ["003100","R' F R D'",7],
  ["000222","D2 B2 D2 L2 R' D2 R",3],
  ["103323","D' F B D2 L2 U'",3],
  ["003300","F U2 B2 D F B2 F' U2",3],
  ["321123","U F' B R2 L2 D'",3],
  ["313113","D' U R' L' U' F B U",3],
  ["000330","D B L B'",7],
  ["100003","R U' R' B",7],
  ["202020","R' B2 U2 B2 R F2 L2",3],
  ["303123","D' L2 U2 F B U'",3],
  ["002220","B L2 B' F2 R2 D2 R2",3],
  ["101321","U2 F' B' D U L2",3],
  ["231213","B F' U2 D2 L2 R L",3],
  ["100300","F2 B2 D B2 F2 U'",3],
  ["030001","D R D' B'",7],
  ["220002","L' R2 U2 L U2 B2 U2",3],
  ["220200","U2 R' F2 D2 F2 R'",3],
  ["121301","R2 D U B' F' U2",3],
  ["001003","L2 R2 F' R2 L2 B",3],
  ["310332","L2 U D L' R' B2",3],
  ["313313","D B F U L' R'",3],
  ["200022","L2 U2 B2 U2 R U2 R'",3],
  ["233031","F2 U2 F' B' L R",3],
  ["033213","R' L' B F R2 D2",3],
  ["112130","R2 F2 R L D' U'",3],
  ["113113","F R' U' D' L' B",3],
  ["123303","F D2 R2 U D' U2 B",3],
  ["030010","B2 R B2 D2 L' D2",3],
  ["123321","L2 F B' D U' R2",3],
  ["130332","L R D2 B2 D' U'",3],
  ["123101","B2 U' D' F B R2",3],
  ["301121","L2 D2 B' F' U D",3],
  ["002202","L2 B2 L2 D' F2 D'",3],
  ["320120","L2 U B2 D2 R2 D B2",3],
  ["003001","U2 L2 B' L2 U2 F",3],
  ["311311","B' R' U D L' F'",3],
  ["031233","L B' F' D2 B2 R",3],
  ["300100","L2 B2 D' L2 B2 U",3],
  ["112233","F' D B F' L R' U' D",3],
  ["211233","L R' F' B D2 U2",3],
  ["330132","R U2 B2 D' U' L",3],
  ["213033","L2 U2 R' L' F B",3],
  ["110312","D B2 U2 R' L' U",3],
  ["011213","R' L' F B D2 F2",3],
  ["020022","D2 R2 D2 B' L2 B'",3],
  ["010030","D2 L D2 F2 R' F2",3],
  ["033231","L R F2 D2 B' F'",3],
  ["112332","F2 B2 U' D R' L",3],
  ["202002","U R2 B2 R2 U F2",3],
  ["310112","U R' L' D2 B2 D",3],
  ["213231","F B' U2 D2 R' L",3],
  ["332112","U F2 B2 L' R D'",3],
  ["132330","L D2 F2 D' U' R",3],
  ["103121","F B D' U' B2 L2",3],
  ["323103","B' F U2 R2 U' D' B2",3],
  ["102302","D L2 U2 F2 U L2 B2",3],
  ["323301","D B' F' R2 F2 U",3],
  ["131133","F L R F B F U' D'",3],
  ["312330","U D R' L' F2 L2",3],
  ["331331","F' L U D R B'",3],
  ["132312","L' F2 B2 U' D R",3],
  ["113313","R' L' U' D2 F B D'",3],
  ["022002","R U2 B2 U2 R F2",3],
  ["030030","U2 R U2 F2 B2 L B2 F2",3],
  ["101123","F2 L2 B F D' U'",3],
  ["213011","L' B2 U2 B F R'",3],
  ["200220","F2 L' D2 L' F2 U2",3],
  ["023023","L2 B2 U2 F' R2 F2 U2 B'",3],
  ["330312","L' R' D U R2 B2",3],
  ["220020","U' L2 U' B2 R2 B2",3],
  ["131131","D' R L U' B' F'",3],
  ["233013","F B R' L' U2 R2",3],
  ["032012","R2 B2 R' U2 F2 L' U2",3],
  ["202200","F D2 F L2 U2 L2",3],
  ["011231","L R D2 R2 F' B'",3],
  ["132110","D' U' R L F2 L2",3],
  ["231033","B R2 F2 U2 L R' F",3],
  ["121103","F2 R2 F2 B F' D' U'",3],
  ["112310","L' U2 F2 D U R'",3],
  ["312132","U D' L R' B2 F2",3],
  ["303101","D U R2 B2 D2 R2 B F",3],
  ["332310","L' F2 R2 D U R'",3],
  ["332130","U2 F2 U' D' R L",3],
  ["013022","U' L2 R' D' U B2 F D",3],
  ["130112","L2 D' U' R L B2",3],
  ["022020","F D2 L2 D2 F R2",3],
  ["100100","U' R2 U2 B2 D' B2 U2 R2",3],
  ["303303","R2 D U B2 F2 R2 F' B'",3],
  ["021203","D2 B D2 B' F' D2 B R2",3],
  ["120320","U2 R2 F2 U L2 F2 D",3],
  ["210230","R2 U2 F R L' F' D2 L2",3],
  ["211013","R' B2 U2 R L' F' B' R'",3],
  ["321101","R2 D2 B' F' D U",3],
  ["321303","B' F' D U B2 R2",3],
  ["322100","R2 U D' R2 U R2 F2 U'",3],
  ["121121","R2 F2 D' U F B' L2 U2",3],
  ["332121","D2 R L' F2 U L' D B'",3],
  ["023021","F L2 D2 B R2 B2 D2",3],
  ["303321","R2 B' U D F2 L2 F' R2",3],
  ["021010","B' L D2 F' L2 B R2 D2",3],
  ["200202","R2 B' U2 B' R2 D2",3],
  ["222222","B F D2 L2 B F U2 R2",3],
  ["221003","F B U2 F R2 D2 F D2",3],
  ["010232","U2 R' F2 U2 L D2 F2 B2",3],
  ["231011","U2 L2 F' B' L' R' L2 R2",3],
  ["212232","D2 L' F2 U2 R B2 R2 L2",3],
  ["020220","D B2 L2 B2 D R2",3],
  ["133113","L2 R D' U' L B F",3]];
const centerGenerators = relators.map(([delta, word, count]) => ({
  delta: [...delta].map(Number), moves: parseMoves(Array(count).fill(word).join(' '), 3),
}));
function addCenters(a, b) {
  let result = 0;
  for (let i = 0; i < 6; i++) result |= ((((a >> (i * 2)) & 3) + b[i]) & 3) << (i * 2);
  return result;
}
function centerCorrection(history, normalMoves) {
  const twists = Array(6).fill(0), faces = 'URFDLB';
  for (const token of [...history, ...normalMoves.map(move => formatTurn(move, 3))]) {
    const face = faces.indexOf(token[0]);
    twists[face] = (twists[face] + (token.endsWith("'") ? 3 : token.endsWith('2') ? 2 : 1)) % 4;
  }
  const target = addCenters(0, twists.map(value => (4 - value) % 4));
  const dist = new Uint16Array(4096).fill(65535), previous = new Int16Array(4096).fill(-1), used = new Uint8Array(4096), via = new Int16Array(4096);
  dist[0] = 0;
  for (;;) {
    let current = -1;
    for (let i = 0; i < 4096; i++) if (!used[i] && (current < 0 || dist[i] < dist[current])) current = i;
    if (current < 0 || dist[current] === 65535) return null;
    if (current === target) {
      const path = [];
      while (current) { path.push(centerGenerators[via[current]].moves); current = previous[current]; }
      return path.reverse().flat();
    }
    used[current] = 1;
    centerGenerators.forEach((generator, i) => {
      const next = addCenters(current, generator.delta), cost = dist[current] + generator.moves.length;
      if (cost < dist[next]) { dist[next] = cost; previous[next] = current; via[next] = i; }
    });
  }
}

export async function solve(history) {
  const cube = new Cube(3);
  const picture = new PictureState(3);
  for (const token of history) {
    for (const move of parseMoves(token, 3)) { cube.apply(move); picture.apply(move); }
  }
  if (picture.isSolved()) return [];
  let normalMoves;
  try { normalMoves = await solveSmallCube(cube); }
  catch (error) {
    // The bounded search can time out; retain a complete two-phase fallback.
    const { default: ThreeByThree } = await import('../vendor/cubejs/solve.mjs');
    ThreeByThree.initSolver();
    const fallback = new ThreeByThree();
    for (const token of history) fallback.move(token);
    normalMoves = parseMoves(fallback.solve(), 3);
  }
  const solution = [];
  for (const move of normalMoves) {
    picture.apply(move);
    solution.push(move);
  }
  const standardCorrection = [];
  finishPicture(picture, move => standardCorrection.push(move));
  const shorterCorrection = centerCorrection(history, normalMoves);
  solution.push(...(shorterCorrection && shorterCorrection.length < standardCorrection.length ? shorterCorrection : standardCorrection));
  // finishPicture updates its own state for fixed centers; verify the entire
  // sequence independently, including the original position.
  const check = new PictureState(3);
  for (const token of history) for (const move of parseMoves(token, 3)) check.apply(move);
  for (const move of solution) check.apply(move);
  if (!check.isSolved()) throw new Error('Mastermorphix solution verification failed.');
  return solution;
}
