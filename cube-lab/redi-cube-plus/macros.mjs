// Give the stabilizer engine short, low-support words so it does not have
// to synthesize all such moves by expanding much longer Schreier words.
const compose=(a,b)=>a.map(v=>b[v]);
const inverse=w=>w.slice().reverse().map(i=>i^1);
function comm(a,b){
  const map=[a.map,b.map,a.backward,b.backward].reduce(compose);
  const moved=map.reduce((c,v,i)=>c+Number(i!==v),0);
  if(!moved)return null;
  const backward=[b.map,a.map,b.backward,a.backward].reduce(compose);
  return {map,backward,moved,ids:[...a.ids,...b.ids,...inverse(a.ids),...inverse(b.ids)]};
}
export function rediPlusMacros(main,limit,orbits,maxEach){
  const cache=new Map();
  const save=o=>{
    const k=o.map.join(','), old=cache.get(k);
    if(!old||old.ids.length>o.ids.length)cache.set(k,o);
  };
  const basic=main.map(g=>({...g,ids:[g.word.move]}));
  for(const a of basic)for(const b of basic){
    const pair=comm(a,b);if(!pair)continue;save(pair);
    for(const c of basic){const nested=comm(pair,c);if(nested)save(nested);}
  }
  const counts=new Map(), shortest=[];
  for(const a of [...cache.values()].sort((a,b)=>a.moved-b.moved||a.ids.length-b.ids.length)){
    const type=orbits.map(o=>o.reduce((c,i)=>c+Number(a.map[i]!==i),0)).join(',');
    const n=counts.get(type)??0;
    if(n>=maxEach)continue;
    counts.set(type,n+1);shortest.push(a);
    if(shortest.length>=limit)break;
  }
  const maps=new Map(basic.map(g=>[g.word.move,g.map]));
  for(const {map,ids} of shortest){
    const actual=ids.map(id=>maps.get(id)).reduce(compose);
    if(actual.some((v,i)=>v!==map[i]))throw Error('Invalid Redi Plus macro action.');
  }
  const word=ids=>({parts:ids.map(move=>({move,length:1})),length:ids.length});
  return shortest.flatMap(({map,backward,ids})=>[
    {map,backward,word:word(ids)},{map:backward,backward:map,word:word(inverse(ids))}
  ]);
}
