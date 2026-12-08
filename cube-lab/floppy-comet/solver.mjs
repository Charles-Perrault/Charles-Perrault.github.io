import {createPuzzle} from './model.mjs';
const invert=p=>p.reduce((q,x,i)=>(q[x]=i,q),p.slice());
const compose=(p,q)=>p.map(x=>q[x]);
const first=p=>p.findIndex((x,i)=>x!==i);
const id=n=>Uint8Array.from({length:n},(_,i)=>i);
const key=p=>p.join(',');
function join(...words){
  const out=[];
  for(const word of words)for(const x of word){if(out.at(-1)===x)out.pop();else out.push(x);}
  return out;
}
function node(p,word){
  return {p,word,i:first(p),pi:invert(p),wi:word.toReversed()};
}

function tablesFor(strong,bases,n){
  return bases.map(base=>{
    const identity=node(id(n),[]);
    const generators=strong.filter(g=>g.i>=base);
    const orbit=new Map([[base,identity]]), queue=[base];
    // Dijkstra uses physical turn count rather than merely strong-generator
    // edges. This prevents a cheap original half-turn from being bypassed by
    // a much longer Schreier word at the same graph depth.
    const done=new Set();
    while(queue.length){
      queue.sort((a,b)=>orbit.get(b).word.length-orbit.get(a).word.length);
      const x=queue.pop();
      if(done.has(x))continue;
      done.add(x);
      const path=orbit.get(x);
      for(const g of generators){
        const y=g.p[x];
        if(done.has(y))continue;
        const word=join(path.word,g.word);
        if(!orbit.has(y)||orbit.get(y).word.length>word.length){
          orbit.set(y,node(compose(path.p,g.p),word));queue.push(y);
        }
      }
    }
    return {base,generators,orbit};
  });
}

function sift(p,word,tables,from=0){
  for(let i=from;i<tables.length;i++){
    const {base,orbit}=tables[i], image=p[base];
    if(base===image)continue;
    const t=orbit.get(image);
    if(!t)return {p,word};
    p=compose(p,t.pi);word=join(word,t.wi);
  }
  return {p,word};
}

function shortGenerators(moves,n,depth){
  const q=[node(id(n),[])], seen=new Set([key(q[0].p)]);
  const best=new Set(), seeds=[];
  for(const a of q){
    if(a.word.length>=depth)continue;
    for(const [m,p] of moves.entries()){
      if(a.word.at(-1)===m)continue;
      const next=node(compose(a.p,p),[...a.word,m]),code=key(next.p);
      if(seen.has(code))continue;
      seen.add(code);q.push(next);
      // Several inexpensive actions for a deep stabilizer are better than
      // waiting for a potentially long word from the closure pass.
      const label=next.i+'/'+next.p[next.i];
      if(!best.has(label)){best.add(label);seeds.push(next);}
    }
  }
  return {seeds,near:new Map(q.map(g=>[key(g.p),g.wi]))};
}
const done=new Map();
export function compile(variant){
  if(done.has(variant))return done.get(variant);
  const puzzle=createPuzzle(variant),n=puzzle.moves[0].length;
  const bases=Array.from({length:n},(_,i)=>i).filter(i=>puzzle.moves.some(p=>p[i]!==i));
  const {seeds,near}=shortGenerators(puzzle.moves,n,6);
  const strong=puzzle.moves.map((p,m)=>node(p,[m]));
  for(const g of seeds)if(!strong.some(h=>key(h.p)===key(g.p)))strong.push(g);
  for(const g of strong.slice())if(!strong.some(h=>key(h.p)===key(g.pi)))strong.push(node(g.pi,g.wi));
  const seen=new Set(strong.map(g=>key(g.p)));
  let tables;
  for(;;){
    tables=tablesFor(strong,bases,n);
    let added=null;
    outer:for(const [level,{orbit,generators}] of tables.entries())
      for(const [x,t] of orbit)for(const g of generators){
        const y=g.p[x],u=orbit.get(y);
        const p=compose(compose(t.p,g.p),u.pi);
        if(first(p)<0)continue;
        const reduced=sift(p,join(t.word,g.word,u.wi),tables,level+1);
        if(first(reduced.p)<0)continue;
        added=node(reduced.p,reduced.word);
        if(seen.has(key(added.p)))throw Error('Stabilizer closure repeated a strong generator.');
        break outer;
      }
    if(!added)break;
    strong.push(added);seen.add(key(added.p));
    if(!seen.has(key(added.pi))){
      strong.push(node(added.pi,added.wi));seen.add(key(added.pi));
    }
  }
  const size=tables.reduce((n,{orbit})=>n*BigInt(orbit.size),1n);
  const api={puzzle,tables,size,near,longest:Math.max(...strong.map(g=>g.word.length))};
  done.set(variant,api);
  return api;
}

export function solveComet(variant,data,report=()=>{}){
  const {puzzle,tables,near}=compile(variant),state=puzzle.decode(data);
  if(puzzle.solved(state))return [];
  let action=Uint8Array.from(data),moves=near.get(key(action))??[];
  report(undefined,'Factoring the current piece permutation');
  if(!moves.length)for(const {base,orbit} of tables){
    if(action[base]===base)continue;
    const correction=orbit.get(action[base]);
    if(!correction)throw Error('This piece permutation is outside the Floppy Comet move group.');
    action=compose(action,correction.pi);
    moves=join(moves,correction.wi);
  }
  if(!near.has(key(data))&&first(action)>=0)throw Error('Invalid Floppy Comet permutation residue.');
  let replay=state;
  for(const move of moves){
    replay=puzzle.turn(replay,move);
    if(!replay)throw Error('Solution attempted a blocked half-turn.');
  }
  if(!puzzle.solved(replay))throw Error('Floppy Comet solution did not pass replay.');
  report(1,'Solution verified');
  return moves;
}
