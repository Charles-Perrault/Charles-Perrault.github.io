(function (root) {
  "use strict";
  const clip = (x, limit) => Math.max(-limit, Math.min(limit, x));
  function infer(model, x) {
    let a = x.map((v,i) => clip((v-model.mean[i])/model.scale[i],7));
    for (let l=0;l<model.params.length;l+=2) {
      const W=model.params[l], b=model.params[l+1], next=b.slice();
      for (let i=0;i<a.length;i++) for(let j=0;j<next.length;j++) next[j]+=a[i]*W[i][j];
      a = l+2===model.params.length ? next : next.map(x=>Math.max(0,x));
    }
    return a[0];
  }
  function create(model, rules, reference) {
    if (!model || model.version!==undefined && model.version!==1 || !model.allow || !reference) return null;
    function display(game, result, fallback, terminal) {
      const normal = result || {score: typeof fallback==="function" ? undefined : fallback,winner:null};
      const unchanged = () => normal.score===undefined ? {...normal,score:fallback()} : normal;
      if (terminal || result?.winner || (result && !result.analysis)) return unchanged();
      const w=game.size, h=game.height || w;
      const custom=game.board.some(p=>p?.type.startsWith("custom-"));
      const route=w===h?"square":custom?"custom":"rectangle";
      const allowed=result ? model.allow.quick.includes(route) : model.allow.static.includes(route);
      if (!allowed) return unchanged();
      const {base,input}=rules.features(game);
      const current=clip(reference.evaluate(game),1800);
      const x=[...input,clip(base,1800)/600,current/600,w/24,h/24,w*h/576,+custom,+(w===h),+(Boolean(game.captureRoyals))];
      if (x.length!==model.mean.length) return unchanged();
      const learned=clip(current+100*infer(model,x),1800);
      const a=result ? model.blendByRoute[route] : 1;
      const score=result ? a*learned+(1-a)*result.score : learned;
      return Number.isFinite(score) ? {...normal,score,displayModel:"trained"} : unchanged();
    }
    return {display};
  }
  const exports = {create,infer};
  if(typeof module==="object") module.exports=exports;
  else root.FairyEvalDisplay=exports;
})(globalThis);
