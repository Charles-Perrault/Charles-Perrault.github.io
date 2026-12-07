import { DinoCube, dinoMoves, dinoDestinations } from './model.mjs';

const invert = ({corner,direction}) => ({corner,direction:-direction});
const key = ([a,b,c]) => a<b && a<c ? `${a},${b},${c}` : b<c ? `${b},${c},${a}` : `${c},${a},${b}`;
function append(word, move) {
  if(word.at(-1)?.corner!==move.corner) word.push(move);
  else if(word.pop().direction===move.direction) word.push(invert(move));
}

let table;
function cycleWords() {
  if(table) return table;
  const words = new Map(), queue=[];
  // Every generator is already a short 3-cycle on the three incident edges.
  for(const [i, move] of dinoMoves.entries()){
    const p=dinoDestinations[i], a=p.findIndex((to,from)=>to!==from), b=p[a], c=p[b];
    const triple=[a,b,c];
    words.set(key(triple),[move]);
    queue.push(triple);
  }
  // Conjugating a cycle by g moves its slots through g. This finite lookup
  // spans just 440 oriented triples, never the full 239.5M cube states.
  for(const triple of queue){
    const word=words.get(key(triple));
    for(const [i, move] of dinoMoves.entries()){
      const next=triple.map(slot=>dinoDestinations[i][slot]), tag=key(next);
      if(words.has(tag)) continue;
      const plan=[];
      for(const m of [invert(move),...word,move]) append(plan,m);
      words.set(tag,plan);
      queue.push(next);
    }
  }
  if(words.size!==440) throw Error('Dino corner turns did not generate every 3-cycle.');
  return table=words;
}

export function solveDino(snapshot, report=()=>{}) {
  if (!snapshot?.permutation) throw TypeError('Missing Dino Cube edge placement.');
  const model=new DinoCube(snapshot.permutation);
  if(model.solved) return [];
  const words=cycleWords(), plan=[];
  // An even permutation cannot leave exactly two wrong slots. For any
  // other unsolved arrangement, fix a slot i by sending its piece from a
  // to i through a 3-cycle involving another wrong slot b. This never
  // disturbs an already fixed slot and must terminate.
  while(!model.canonical){
    const p=model.permutation, wrong=p.flatMap((piece,slot)=>piece===slot?[]:[slot]);
    if(wrong.length<3) throw Error('Impossible Dino Cube edge placement.');
    let selected=null, score=Infinity;
    for(const i of wrong){
      const a=p.indexOf(i);
      for(const b of wrong){
        if(b===a || b===i) continue;
        const word=words.get(key([a,i,b]));
        const fixed=1+Number(p[i]===b)+Number(p[b]===a);
        const value=word.length-3*fixed;
        if(value<score){score=value; selected=word;}
      }
    }
    for(const move of selected){model.turn(move);append(plan,move);}
    report(model.permutation.filter((piece,slot)=>piece===slot).length/12,'Placing Dino Cube edges');
  }
  const replay=new DinoCube(snapshot.permutation);
  if(!plan.every(move=>replay.turn(move))||!replay.canonical) throw Error('Dino Cube solution failed verification.');
  return plan;
}
