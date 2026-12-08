// Assign the unlabeled geometry a cut-signature graph, keeping the distinct
// home-labeled pose for the tree representative at every node.
const shapeKey=shapes=>shapes.toSorted((a,b)=>a-b).join(',');
export function shapeClosure(M,report=()=>{}){
 const {compose,inverse,home,legal,turn,stateShapes,moves}=M;
 const states=[], nodes=new Map(), generators=new Map();
 const add=(state,shapes,path)=>{
  const at=new Map(shapes.map((type,i)=>[type,i]));
  if(at.size!==shapes.length)throw Error('Shape contains overlapping slots.');
  const node={state,at,path,inv:state.map(inverse)};
  nodes.set(shapeKey(shapes),node);
  states.push(node);
  return node;
 };
 add(home(),stateShapes(home()),[]);
 const revert=path=>path.toReversed().map(id=>moves[id].inverse);
 for(let i=0;i<states.length;i++){
  const node=states[i];
  for(const move of legal(node.state)){
   const state=turn(node.state,move),shapes=stateShapes(state);
   const key=shapeKey(shapes), target=nodes.get(key);
   if(!target){add(state,shapes,node.path.concat(move));continue;}
   const slots=shapes.map(type=>target.at.get(type)), delta=state.map((pose,j)=>compose(target.inv[slots[j]],pose));
   if(slots.every((v,j)=>v===j&&delta[j]===0))continue;
   const keyLoop=slots.join(',')+';'+delta.join(',');
   const length=node.path.length+1+target.path.length;
   if((generators.get(keyLoop)?.length??Infinity)<=length)continue;
   generators.set(keyLoop,{slots,delta,sequence:node.path.concat(move,revert(target.path)),length});
  }
  if(i&&i%512===0)report('Cut shapes and loop bases: '+i.toLocaleString());
 }
 return {nodes,generators:[...generators.values()].sort((a,b)=>a.length-b.length),restore:state=>{
  const node=nodes.get(shapeKey(stateShapes(state)));
  return node?revert(node.path):null;
 }};
}
