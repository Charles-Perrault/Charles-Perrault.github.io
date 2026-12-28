'use strict';
const $ = id => document.getElementById(id);
const num = x => x.toLocaleString('en-US',{maximumFractionDigits:1});
const stamp = d => Date.parse(d+'T12:00Z');
const date = (d,year=true) => new Date(stamp(d)).toLocaleDateString('en-US',{month:'short',day:'numeric',year:year?'numeric':undefined,timeZone:'UTC'});
const day = 86400000;
const formulas = {
  Brzycki: [ (w,r)=>w/(1.0278-.0278*r), 'w / (1.0278 − 0.0278r)' ],
  Epley: [ (w,r)=>w*(1+r/30), 'w × (1 + r / 30)' ],
  Lombardi: [ (w,r)=>w*r**.1, 'w × r⁰·¹' ]
};
let source, names, lifts, selected, metric='e1RM', period='All', model='Brzycki', extra=[], series=[], current;
const storeKey='cp-workout-v1';
const priority=[
  'Bench Press', 'Incline Bench Press', 'Shoulder Press', 'Seated Shoulder Press',
  'Cable Overhead Tricep Extension', 'Tricep Pushdown', 'Incline Dumbbell Curl',
  'Machine Chest Fly', 'Cable Lateral Raise', 'Lat Pulldown', 'Wrist Curl',
  'Leg Extension', 'Single Leg Extension', 'Seated Leg Curl'
];
const recentStart='2026-10-01';
const recentEnd='2026-12-01';
const slug = name => name.toLowerCase().replace(/'/g,'').replace(/[^a-z0-9]+/g,'-');
const estimate = a => a[2]===1?a[1]:a[2]>0 && a[2]<37?formulas[model][0](a[1],a[2]):0;
const sort = (a,b)=>a[0].localeCompare(b[0]);
function type(n){
  if(lifts[n].some(a=>a[4]))return 'Time';
  return lifts[n].every(a=>!a[1])?'Reps':'e1RM';
}
function performance(n,m=type(n)){
  const unit={e1RM:'lb',Weight:'lb',Volume:'lb',Reps:'reps',Time:'sec'}[m];
  const daily=new Map();
  let reps=0, volume=0;
  for(const a of lifts[n]){
    const [d,w,r,,s]=a;
    const v={e1RM:estimate(a),Weight:w,Volume:w*r,Reps:r,Time:s}[m];
    reps+=r;
    volume+=w*r;
    if(m==='e1RM'&&!v)continue;
    let p=daily.get(d);
    if(!p){p={d,t:stamp(d),v,a,count:0}; daily.set(d,p)}
    else if(m==='Volume')p.v+=v;
    else if(v>p.v||v===p.v&&(m==='Reps'?w>p.a[1]:r>p.a[2])){p.a=a;p.v=v}
    p.count++;
  }
  let best,records=0;
  const pts=[...daily.values()];
  for(const p of pts){
    if(!best||p.v>best.v){best=p;records++;p.pr=true}
    p.high=best.v;
  }
  return {pts,best,unit,records,reps,volume};
}
function describe(a,n=selected){
  if(a[4])return num(a[4])+' sec';
  if(body(n)){
    const delta=a[1]-160;
    return num(a[1])+' lb × '+a[2]+' <small>('+(delta>0?'+':'')+(delta?num(delta):'BW')+')</small>';
  }

  return a[1]?num(a[1])+' lb × '+a[2]:a[2]+' reps';
}
function spark(n,large=false){
  const {pts}=performance(n), vals=pts.map(p=>p.v),max=Math.max(...vals),min=Math.min(...vals);
  const w=large?260:48,h=large?80:24;
  const x=i=>pts.length===1?w/2:2+i/(pts.length-1)*(w-4),y=v=>max===min?h/2:h-3-(v-min)/(max-min)*(h-6);
  const points=pts.map((p,i)=>x(i)+','+y(p.v)).join(' ');
  return `<svg aria-hidden="true" class="spark" viewBox="0 0 ${w} ${h}">${large?`<path d="M0 1H260 M0 40H260 M0 79H260" stroke="var(--hair)" stroke-dasharray="3 3"/>`:''}
  <polyline points="${points}" stroke="currentColor" stroke-width="${large?1.9:1.35}" fill="none" stroke-linejoin="round"/>
  <circle cx="${x(pts.length-1)}" cy="${y(vals.at(-1))}" r="${large?3.2:1.9}" fill="var(--hot)"/></svg>`;
}
// A cutaway-style plate stack, drawn from the end of a knurled shaft.
function iron(){
  const ellipse=(x,y,a,b,fill,stroke='#1c1d19',sw=1)=>`<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
  function plate(x,r,t,red){
    let s='';
    for(let j=t;j>=0;j-=2)s+=ellipse(x+j,73,r*.58,r,red?'#ff5426':'#20211b',red?'#812e16':'#55554b',.7);
    s+=ellipse(x,73,r*.58,r,red?'#ff5526':'#23241e','#181915',2);
    for(const f of [.91,.78,.74,.32,.27])s+=ellipse(x,73,r*.58*f,r*f,'none',red?'#542010':'#b0b0a0',f===.78?2:1);
    for(let k=0;k<36;k++){
      const a=k*Math.PI/18,xx=Math.cos(a)*r*.58,yy=Math.sin(a)*r;
      s+=`<path d="M${x+xx*.91} ${73+yy*.91}l${xx*.08} ${yy*.08}" stroke="#181915" stroke-width="1"/>`;
    }
    return s;
  }
  return `<svg class="art" aria-hidden="true" viewBox="0 0 330 154" fill="none">
  <defs><pattern id="dots" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".9" fill="#c3c4b9"/></pattern>
  <pattern id="grip" width="6" height="6" patternUnits="userSpaceOnUse"><path stroke="#48493e" stroke-width=".85" d="M0 0L6 6M0 6L6 0"/></pattern></defs>
  <path fill="url(#dots)" d="M3 5h326v145H3z"/>
  <g transform="rotate(-10 166 73)">
  <path d="M95 65h235v16H95z" stroke="#191b17" stroke-width="2" fill="#f6f4e8"/><path fill="url(#grip)" d="M228 66h102v14H228z"/><path stroke="#181915" stroke-width="2" d="M190 78h140"/>
  ${plate(169,66,20,false)}${plate(145,66,18,true)}${plate(124,55,14,false)}${plate(106,40,12,true)}
  <path d="M26 60h82q12 13 0 26H26z" stroke="#181915" stroke-width="2" fill="#f5f4e9"/>
  <path stroke="#20211b" d="M26 64h83M26 79h83M26 82h83M26 84h83M42 61v24M46 61v24M88 61v24M92 61v24"/>
  ${ellipse(26,73,8,13,'#e0e0d3','#111',2)}${ellipse(26,73,5,9,'#24241f')}
  </g><path stroke="#24251f" d="M244 100h60m-30-4v8m-25-6v4m50-4v4M37 33h36l18 16"/><circle cx="91" cy="49" r="2.5" fill="#1c1d19"/>
  <text x="238" y="121" font-size="10" fill="#45483f" font-family="monospace">Ø 28.5 mm</text></svg>`;
}
const standards={"dumbbell-shoulder-press":[29,44,63,85,110],"dumbbell-curl":[16,28,45,66,89],"hammer-curl":[20,32,48,67,87],"incline-dumbbell-bench-press":[42,58,79,102,127],"leg-extension":[96,148,214,293,379],"shoulder-press":[63,90,124,163,206],"dumbbell-bench-press":[37,56,80,109,140],"squat":[145,199,265,340,421],"chin-ups":[1,8,14,22,30],"seated-cable-row":[93,131,177,231,289],"bench-press":[108,148,196,250,308],"hex-bar-deadlift":[197,261,339,426,519],"lat-pulldown":[95,131,174,224,278],"barbell-curl":[42,65,94,129,167],"pull-ups":[0,7,14,22,30],"push-ups":[5,20,40,63,88],"dips":[3,10,20,32,43],"incline-bench-press":[95,130,172,220,271],"deadlift":[174,236,312,398,490]};
const levels=['Beginner','Novice','Intermediate','Advanced','Elite'];
function benchmark(n){
  const limits=standards[slug(n)];
  if(!limits)return null;
  const reps=['Pull Ups','Chin Ups','Dips','Push Ups'].includes(n);
  const value=reps?Math.max(0,...lifts[n].filter(a=>a[1]===(n==='Push Ups'?0:160)).map(a=>a[2])):performance(n).best.v;
  if(!value)return null;
  const index=limits.filter(v=>value>=v).length-1;
  return {value,index,limits,level:levels[index]||'Below beginner',unit:reps?'reps':'lb'};
}
const signed=(x,s='%')=>(x>0?'+':'')+num(x)+s;
function changes(n){
  const {pts,best,unit}=performance(n), first=pts[0],last=pts.at(-1);
  let jump,pr;
  for(let i=1;i<pts.length;i++){
    const p=pts[i],prev=pts[i-1];
    if(prev.v>0){
      const delta=(p.v/prev.v-1)*100;
      if(!jump||delta>jump.delta)jump={prev,p,delta};
    }
    const diff=p.high-prev.high;
    if(diff>0&&(!pr||diff>pr.diff))pr={prev,p,diff};
  }
  const gain=pts.length>1&&first.v?(last.v/first.v-1)*100:null;
  return {first,last,best,jump,pr,unit,gain,days:pts.length};
}
function sortedNames(){
  const by=$('sort').value;
  const filter=$('exerciseFilter').value;
  const query=$('search').value.trim().toLowerCase();
  const eligible=names.filter(n=>{
    if(!n.toLowerCase().includes(query))return false;
    if(filter==='main')return priority.includes(n);
    if(filter!=='recent')return true;
    const dates=new Set(lifts[n].map(set=>set[0]).filter(d=>d>=recentStart&&d<recentEnd));
    return dates.size>=2;
  });
  const items=eligible.map(n=>{
    const {first,last,best,jump,pr,unit,gain,days}=changes(n);
    const peak=days>1&&first.v?(best.v/first.v-1)*100:null;
    const score=({gain,loss:gain===null?null:-gain,jump:jump?.delta>0?jump.delta:null,peak,days,pr:unit==='lb'?pr?.diff:null,
      lb:unit==='lb'&&days>1?last.v-first.v:null,level:benchmark(n)?.index})[by];
    const label=score==null?'—':by==='level'?benchmark(n).level:by==='days'?score+'d':signed(by==='loss'?gain:score,['lb','pr'].includes(by)?' lb':'%');
    return {n,score,label,days};
  }).filter(o=>o.days>=+$('minimum').value);
  if(by==='az')items.sort((a,b)=>a.n.localeCompare(b.n));
  else if(by!=='main')items.sort((a,b)=>(b.score??-1e9)-(a.score??-1e9));
  return items;
}
function progress(n){
  const {first,last,jump,gain,unit}=changes(n);
  if(gain==null)return '<span class="tiny">One training date</span>';
  const line=(a,b)=>num(a.v)+' → '+num(b.v)+' '+unit;
  return `<span class="tiny shift">First → latest　<b>${signed(gain)}</b><br>${line(first,last)}${jump&&jump.delta>0?'<br>Biggest jump　<b>'+signed(jump.delta)+'</b><br>'+line(jump.prev,jump.p)+' · '+date(jump.p.d):''}</span>`;
}
// Front view of the bar and progressively loaded plates.
function plates(i){
  let pair='';
  for(let k=0;k<=i;k++)pair+=`<rect x="${16+k*5}" y="${4+k*1.5}" width="4" height="${26-3*k}" rx="1"/>`;
  return `<svg class="plates" viewBox="-46 0 92 34" aria-hidden="true"><path d="M-45 15h90v4h-90z"/>${pair}<g transform="scale(-1 1)">${pair}</g></svg>`;
}
function rankPanel(n){
  const b=benchmark(n);
  const {first,last,jump,gain,unit}=changes(n);
  const heading=`<div class="row"><h2>Progress</h2><span class="tiny">All time · ${type(n)}${type(n)==='e1RM'?' · '+model:''}</span></div>`;
  const change=gain==null?'':`<div class="row movement"><div><span class="label">First → latest</span><br>${num(first.v)} → ${num(last.v)} ${unit}　<b>${signed(gain)}</b></div>${jump&&jump.delta>0?`<div><span class="label">Biggest jump</span><br>${num(jump.prev.v)} → ${num(jump.p.v)} ${unit}　<b>${signed(jump.delta)}</b><div class="tiny">${date(jump.prev.d)} → ${date(jump.p.d)}</div></div>`:''}</div>`;
  if(!b)return change?'<section class="section">'+heading+change+'</section>':'';
  const {limits,index,value,level,unit:u}=b;
  const caveat=/dumbbell|hammer curl/i.test(n)?' Weight per hand.':/pulldown|cable|leg extension/i.test(n)?' Machine loads vary by equipment.':'';
  return `<section class="section">${heading}${change}<div class="row benchline"><h2 class="red">${level}</h2><span class="tiny">Best ${u==='reps'?'unweighted set':model+' e1RM'}　${num(value)} ${u}${index<4?'　/　'+num(limits[index+1]-value)+' '+u+' to '+levels[index+1]:''}</span></div>
    <div class="rungs">${limits.map((v,i)=>`<div class="${i===index?'active':''}">${plates(i)}<b>${levels[i]}</b><br>${v||'&lt;1'} ${u}</div>`).join('')}</div>
    <p class="tiny"><a href="https://strengthlevel.com/strength-standards/${slug(n)}/lb" target="_blank" rel="noopener noreferrer">Strength Level ↗</a> · 160 lb male lifters.${caveat} Approximate comparison. High reps can inflate estimates.</p></section>`;
}
function sidebar(){
  const visible=sortedNames();
  const grouped=$('sort').value==='main'&&!$('search').value.trim();
  $('count').textContent=visible.length+' / '+names.length;
  $('list').innerHTML=visible.map(({n,label},i)=>{
    const group=priority.includes(n)?'Main lifts':'A — Z';
    const startsGroup=i===0||priority.includes(n)!==priority.includes(visible[i-1].n);
    const heading=grouped&&startsGroup?'<div class="label">'+group+'</div>':'';
    return heading+
    `<a class="indexitem" href="#${slug(n)}" aria-current="${n===selected}"><span>${n}</span>${['main','az'].includes($('sort').value)?spark(n):'<small>'+label+'</small>'}</a>`;
  }).join('')||'<p class="tiny">No matching exercises</p>';
}
function render(){
  sidebar();
  const box=$('content');
  if(!selected){
    series=[];
    const items=sortedNames();
    const filter=$('exerciseFilter').value;
    const title=filter==='main'?'Main lifts':filter==='recent'?'October–November 2026':'All graphs';
    box.innerHTML=`<div class="hero"><div><div class="eyebrow">Training archive</div><h1 class="${filter==='recent'?'long':''}">${title}</h1></div>${iron()}</div>
      <p class="tiny" style="margin-top:16px">${items.length} exercises${filter==='recent'?' · 2+ training days in October–November · full history shown':''}</p>
      <div id="grid">${items.map(({n,label})=>{
        const {best,unit,pts}=performance(n);
        return `<a class="card" href="#${slug(n)}"><div class="row"><h3>${n}</h3><em>${label==='—'?'':label}</em></div>${spark(n,true)}<div class="row"><strong>${num(best.v)} ${unit}</strong><span class="tiny">${type(n)} · ${pts.length}d</span></div>${progress(n)}<span class="label">${benchmark(n)?.level||''}</span></a>`;
      }).join('')||'<p>No matching exercises.</p>'}</div>`;
    return;
  }
  const n=selected,kind=type(n),weighted=kind==='e1RM',timed=kind==='Time';
  const sets=lifts[n],m=metric;
  const {best,unit,pts,records,reps,volume}=performance(n,m);
  const first=pts[0],last=pts.at(-1),gain=first.v?100*(best.v/first.v-1):0;
  series=period==='All'?pts:pts.filter(p=>p.t>last.t-day*(period==='1Y'?365:+period.slice(0,-1)));
  const stat=(lab,value,u,sub)=>`<div class="stat"><div class="label">${lab}</div><div class="num">${value} <small>${u}</small></div><div class="tiny">${sub}</div></div>`;
  const tabs=(items,key)=>items.map(s=>`<button aria-pressed="${s===key}">${s}</button>`).join('');
  const avg=pts.reduce((s,p)=>s+p.v,0)/pts.length;
  box.innerHTML=`<div class="hero"><div><div class="eyebrow">Exercise ${String(names.indexOf(n)+1).padStart(2,'0')} / ${names.length}</div>
    <h1 class="${n.length>15?'long':''}">${n}</h1></div>${iron()}</div>
    <div class="stats">
    ${stat('Best '+m,num(best.v),unit,date(best.d))}
    ${stat('First to best',(gain>0?'+':'')+num(gain),'%',num(first.v)+' → '+num(best.v)+' '+unit)}
    ${stat('Training days',new Set(sets.map(a=>a[0])).size,'',sets.length+' sets · '+(timed?num(sets.reduce((s,a)=>s+a[4],0))+' s':num(reps)+' reps'))}
    ${weighted?stat('Total volume',num(volume),'lb',num(volume/2000)+' US tons'):stat('Daily average',num(avg),unit,'of daily bests')}
    </div>
    <div class="controls"><div class="tabs" id="metrics">${tabs(weighted?['e1RM','Weight','Reps','Volume']:[kind],m)}
    ${m==='e1RM'?`<select id="model" aria-label="Estimation formula">${Object.keys(formulas).map(f=>`<option ${f===model?'selected':''}>${f}</option>`).join('')}</select>`:''}</div>
    <div class="tabs" id="period">${tabs(['30D','90D','1Y','All'],period)}</div></div>
    <div class="row"><div class="legend"><span>${m==='Volume'?'Day total':'Daily best'} (${unit})</span><span>Running record</span></div>
    <div class="tiny hint">${series.length} dates　/　${records} records all-time</div></div>
    <div id="plot" tabindex="0" role="group" aria-label="Daily performance. Use left and right arrows to inspect dates."></div>
    <div class="formula row"><span>${m==='e1RM'?'<b>e1RM</b> = '+formulas[model][1]+'　·　w = lb, r = reps':m==='Volume'?'Volume = Σ (weight × reps) per day':timed?'Longest interval each day':m==='Reps'?'Most reps in a single set':'Heaviest successful set each day'}</span>
    <span>Latest　<b>${num(last.v)} ${unit}</b>　${date(last.d)}</span></div>
    ${body(n)?'<p class="tiny">Body weight　160 lb　'+(n==='Assisted Dips'?'− assistance':'+ added weight')+'　/　All loads include body weight.</p>':''}
    ${rankPanel(n)}
    ${detail(sets,weighted,timed)}
    ${weighted?compare(sets):''}`;
  $('metrics').onclick=e=>{if(e.target.tagName==='BUTTON'){metric=e.target.textContent;render()}};
  $('period').onclick=e=>{if(e.target.tagName==='BUTTON'){period=e.target.textContent;render()}};
  if($('model'))$('model').onchange=e=>{model=e.target.value;render()};
  plot();
}
function plot(){
  const root=$('plot');
  if(!root)return;
  const pts=series, W=root.clientWidth,H=W>620?302:246,L=45,R=W-14,T=27,B=H-32;
  const hi=Math.max(...pts.map(p=>p.high)),lo=Math.min(...pts.map(p=>p.v));
  const rough=Math.max(hi-lo,hi*.08,2)/4,base=10**Math.floor(Math.log10(rough));
  const step=[1,1.5,2,2.5,3,4,5,7.5,10].find(a=>a*base>=rough)*base;
  let bot=Math.max(0,Math.floor(lo/step)*step),top=Math.ceil(hi/step)*step;
  if(top-bot<step*2){top+=step;bot=Math.max(0,bot-step)}
  const a=pts[0].t,b=pts.at(-1).t;
  const x=t=>a===b?(R+L)/2:L+(t-a)/(b-a)*(R-L), y=v=>B-(v-bot)/(top-bot)*(B-T);
  let grid='',labels='';
  for(let v=bot;v<=top+step/100;v+=step){
    grid+=`<path stroke="#d5d5ca" d="M${L} ${y(v)}H${R}"/><text x="${L-9}" y="${y(v)+4}" text-anchor="end">${num(v)}</text>`;
  }
  const ticks=Math.min(Math.max(1,Math.floor((R-L)/(b-a>day*300?118:92))),Math.round((b-a)/day));
  for(let i=0;i<=ticks;i++){
    const t=a+Math.round(i/(ticks||1)*(b-a)/day)*day;
    const label=new Date(t).toLocaleDateString('en-US',{month:'short',day:'numeric',year:b-a>day*300?'2-digit':undefined,timeZone:'UTC'});
    labels+=`<path d="M${x(t)} ${T}V${B}" stroke="#d7d8ce" stroke-dasharray="2 4"/><text x="${x(t)}" y="${H-9}" text-anchor="${!ticks?'middle':i===0?'start':i===ticks?'end':'middle'}">${label}</text>`;
  }
  const trace=pts.map(p=>x(p.t)+','+y(p.v)).join(' ');
  const record=pts.map((p,i)=>(i?'H':'M')+x(p.t)+(i?'V':' ')+y(p.high)).join(' ');
  const peak=pts.find(p=>p.v===hi);
  const flag=peak?Math.max(L+20,Math.min(R-22,x(peak.t))):R-22;
  root.innerHTML=`<svg height="${H}" viewBox="0 0 ${W} ${H}" class="axes" aria-hidden="true">
    <defs><pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M-1 1L1-1M0 5L5 0M4 6L6 4" stroke="#888e79" opacity=".32"/></pattern></defs>
    ${grid}${labels}
    <polygon points="${x(a)},${B} ${trace} ${x(b)},${B}" fill="url(#hatch)"/>
    <polyline points="${trace}" stroke="#20231c" stroke-width="1.85" stroke-linejoin="round" fill="none"/>
    <path d="${record}" stroke="var(--hot)" stroke-width="2.5" fill="none"/>
    ${pts.map(p=>`<circle cx="${x(p.t)}" cy="${y(p.v)}" r="${p.pr?4:3.15}" stroke="var(--paper)" stroke-width="1.2" fill="${p.pr?'var(--red)':'var(--ink)'}"/>`).join('')}
    <text fill="var(--red)" x="${flag}" y="${y(hi)-11}" text-anchor="middle" font-weight="bold">${num(hi)}</text>
    <g id="cursor" visibility="hidden"><path stroke="#5c5e53" stroke-dasharray="3 2" d="M0 ${T}V${B}"/><circle r="5.5" fill="var(--paper)" stroke="var(--red)" stroke-width="3"/></g>
    </svg><div class="tips" role="status" hidden></div>`;
  const tips=root.lastElementChild, cursor=$('cursor');
  current=pts.length-1;
  function show(i){
    current=i;
    const p=pts[i],xx=x(p.t);
    cursor.setAttribute('visibility','visible');
    cursor.setAttribute('transform','translate('+xx+' 0)');
    cursor.lastElementChild.setAttribute('cy',y(p.v));
    tips.innerHTML=date(p.d)+'<strong>'+num(p.v)+' '+(metric==='Reps'?'reps':metric==='Time'?'sec':'lb')+'</strong>'+(metric==='Volume'?p.count+' sets':describe(p.a))+'<br>Record　'+num(p.high);
    tips.hidden=false;
    tips.style.left=Math.max(0,Math.min(W-tips.offsetWidth,xx>W/2?xx-tips.offsetWidth-14:xx+14))+'px';
    tips.style.top=Math.max(0,Math.min(B-tips.offsetHeight,y(p.v)-40))+'px';
  }
  const hide=()=>{cursor.setAttribute('visibility','hidden');tips.hidden=true};
  root.onpointermove=root.onpointerdown=e=>{
    const px=e.clientX-root.getBoundingClientRect().left;
    show(pts.reduce((k,p,i)=>Math.abs(x(p.t)-px)<Math.abs(x(pts[k].t)-px)?i:k,0));
  };
  root.onpointerleave=e=>{if(e.pointerType!=='touch')hide()};
  root.onblur=hide;
  root.onkeydown=e=>{
    if(e.key==='Escape')hide();
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();show(Math.max(0,Math.min(pts.length-1,current+(e.key==='ArrowLeft'?-1:1))))}
  };
}
// Compare on paired training dates, so an old single never becomes a new target.
function compare(sets){
  const dates=new Map();
  for(const a of sets){
    if(!dates.has(a[0]))dates.set(a[0],{single:0,multi:[]});
    const d=dates.get(a[0]);
    if(a[2]===1)d.single=Math.max(a[1],d.single);
    else if(a[2]>=2&&a[2]<=12)d.multi.push(a);
  }
  const pairs=[...dates.values()].filter(d=>d.single&&d.multi.length);
  if(!pairs.length)return '';
  const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
  const scores=Object.entries(formulas).map(([name,[fn]])=>{
    const diffs=pairs.map(d=>Math.max(...d.multi.map(a=>fn(a[1],a[2])))-d.single);
    return {name,mae:mean(diffs.map(Math.abs)),bias:mean(diffs)};
  });
  const max=Math.max(...scores.map(s=>s.mae),.01);
  return `<section class="section comparison"><div class="row"><h2>Estimate vs. single</h2><span class="eyebrow">${pairs.length} paired ${pairs.length===1?'day':'days'}</span></div>
    <p>How close was each formula to the heaviest single logged that day?</p>
    <table><thead><tr><th>Model</th><th class="bar"></th><th>Avg. miss</th><th>Bias</th></tr></thead><tbody>
    ${scores.map(s=>`<tr><td>${s.name}</td><td class="bar"><i class="${s.name===model?'peak':''}" style="width:${s.mae/max*100}%"></i></td><td>${num(s.mae)} lb</td><td>${s.bias>0?'+':''}${num(s.bias)} lb</td></tr>`).join('')}
    </tbody></table>
    <p class="tiny">Each model uses its highest estimate from 2–12 reps on the same date. Average miss measures absolute error. Positive bias means the estimate ran high. A logged single can be below a true max.</p></section>`;
}
function detail(sets,weighted,timed){
  const rec=new Map(), singles=sets.filter(a=>a[2]===1);
  const one=Math.max(...singles.map(a=>a[1]));
  for(const a of sets){
    const k=weighted?a[2]:a[0].slice(0,7);
    const v=b=>weighted?b[1]:timed?b[4]:b[2];
    if(!rec.has(k)||v(a)>v(rec.get(k)))rec.set(k,a);
  }
  const max=Math.max(...[...rec.values()].map(a=>weighted?a[1]:timed?a[4]:a[2]));
  const rows=[...rec].sort(([a],[b])=>weighted?a-b:b.localeCompare(a)).map(([k,a])=>{
    const w=weighted?a[1]:timed?a[4]:a[2];
    return `<tr><td>${k}</td><td class="bar"><i class="${w===max?'peak':''}" style="width:${100*w/max}%"></i></td><td>${num(w)}</td><td>${weighted?num(estimate(a)):date(a[0],false)}</td></tr>`;
  }).join('');
  const bw=body(selected);
  return `<div class="duo"><section class="section"><h2>${weighted?'Rep records':'Monthly bests'}</h2>
  <div class="tiny">${weighted?(singles.length?'Best actual single　'+num(one)+' lb':'No singles logged')+'　/　'+model:'Highest set in each month'}</div>
  <div class="scroll"><table><thead><tr><th colspan="2">${weighted?'Reps':'Month'}</th><th>${weighted?'lb':timed?'sec':'reps'}</th><th>${weighted?'e1RM':'Date'}</th></tr></thead><tbody>${rows}</tbody></table></div></section>
  <section class="section"><h2>Set log</h2><p class="tiny">${bw?'160 lb body weight '+(selected==='Assisted Dips'?'− assistance':'+ added load'):'Newest first · all training dates'}</p>
  <div class="scroll"><table><thead><tr><th>Date</th><th>Set</th>${weighted?'<th>e1RM</th>':''}<th>Source</th></tr></thead><tbody>
  ${sets.slice().reverse().map(a=>`<tr><td>${date(a[0]).replace(', 20',", ’")}</td><td>${describe(a)}</td>${weighted?'<td>'+(estimate(a)?num(estimate(a)):'—')+'</td>':''}<td>${a[3]==='Local'?'<button class="red" data-del="'+a[6]+'">Delete</button>':a[3]}</td></tr>`).join('')}
  </tbody></table></div></section></div>`;
}
const body=n=>['Pull Ups','Chin Ups','Dips','Assisted Dips'].includes(n);
function setup(){
  lifts={};
  for(const n of names){
    const rows=source[n].concat(extra.flatMap(([name,...a],i)=>name===n?[[...a,i]]:[])).sort(sort);
    lifts[n]=rows.map(a=>body(n)?[a[0],160+(n==='Assisted Dips'?-a[1]:a[1]),...a.slice(2)]:a);
  }
  const sets=Object.values(lifts).flat().sort(sort);
  $('totals').textContent=names.length+' exercises · '+sets.length+' sets · '+new Set(sets.map(a=>a[0])).size+' training days';
  $('span').textContent=date(sets[0][0])+' – '+date(sets.at(-1)[0]);
  route();
}
function route(){
  const hash=location.hash.slice(1);
  selected=hash==='all'?null:names.find(n=>slug(n)===hash)||names[0];
  document.title=(selected||'All graphs')+' · Lift Log — Charles Perrault';
  metric=selected?type(selected):'e1RM';
  $('library').classList.remove('open');
  $('search').value='';
  render();
  window.scrollTo(0,0);
  const active=$('list').querySelector('[aria-current="true"]');
  if(active)$('list').scrollTop=Math.max(0,active.offsetTop-$('list').offsetTop-50);
}
function browse(){
  $('library').classList.add('open');
  $('search').focus();
}
function save(changes){
  try{localStorage.setItem(storeKey,JSON.stringify(changes))}
  catch{alert('Browser storage unavailable. No change saved.');return}
  extra=changes;
  setup();
  $('editor').close();
}
function inputs(){
  const n=$('exercise').value,timed=type(n)==='Time',assist=n==='Assisted Dips';
  $('weightLabel').hidden=type(n)!=='e1RM';
  $('weightLabel').firstElementChild.textContent=assist?'Assistance (lb)':body(n)?'Added weight (lb)':'Weight (lb)';
  $('weight').value=body(n)||$('weightLabel').hidden?0:'';
  $('weight').min=body(n)||$('weightLabel').hidden?0:.01;
  $('weight').max=assist?159.99:99999;
  $('repLabel').textContent=timed?'Seconds':'Reps';
}
function wire(){
  $('sort').onchange=$('minimum').onchange=()=>{
    if(selected)sidebar();else render();
    $('list').scrollTop=0;
    if(!selected)window.scrollTo(0,0);
  };
  $('exerciseFilter').onchange=$('sort').onchange;
  $('search').oninput=()=>{if(selected)sidebar();else render()};
  $('search').onkeydown=e=>{if(e.key==='Enter')$('list').querySelector('a')?.click()};
  $('close').onclick=()=>$('library').classList.remove('open');
  $('browse').onclick=browse;
  $('all').onclick=()=>{location.hash='all';$('close').click()};
  document.addEventListener('keydown',e=>{
    if(document.querySelector('dialog[open]'))return;
    if(e.key==='Escape'){$('close').click();$('search').blur();$('search').value='';if(selected)sidebar();else render()}
    if(e.key==='/'&&!e.ctrlKey&&!e.metaKey){e.preventDefault();browse()}
  });
  $('list').onclick=e=>{if(e.target.closest('a'))$('close').click()};
  $('notes').onclick=()=>$('info').showModal();
  $('exercise').innerHTML=names.map(n=>'<option>'+n+'</option>').join('');
  $('exercise').onchange=inputs;
  $('add').onclick=()=>{
    $('exercise').value=selected||names[0];
    $('day').value=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
    $('reps').value='';inputs();$('editor').showModal();
  };
  $('editor').querySelector('.dismiss').onclick=()=>$('editor').close();
  $('entry').onsubmit=e=>{
    e.preventDefault();
    const n=$('exercise').value,timed=type(n)==='Time',r=+$('reps').value;
    save([...extra,[n,$('day').value,+$('weight').value,timed?0:r,'Local',timed?r:0,0]]);
    location.hash=slug(n);
  };
  $('content').onclick=e=>{
    if(e.target.dataset.del!==undefined&&confirm('Delete this local set?'))save(extra.filter((_,i)=>i!==+e.target.dataset.del));
  };
  $('csv').onclick=()=>{
    const rows=names.flatMap(n=>lifts[n].map(a=>[a[0],n,a[1],a[2],a[3],a[4],a[5],type(n)==='e1RM'&&estimate(a)?num(estimate(a)).replaceAll(',',''):''])).sort(sort);
    const file=new Blob(['Date,Exercise,Effective weight lb,Reps,Source,Seconds,Distance,'+model+' e1RM lb\r\n'+rows.map(a=>a.join(',')).join('\r\n')],{type:'text/csv'});
    const link=document.createElement('a');link.href=URL.createObjectURL(file);link.download='lift-log.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000);
  };
  window.addEventListener('hashchange',route);
  window.addEventListener('resize',plot);
}
async function start(){
  source=await (await fetch('sets.json?v=2')).json();
  names=priority.filter(n=>Object.hasOwn(source,n)).concat(Object.keys(source).filter(n=>!priority.includes(n)));
  try{
    const rows=JSON.parse(localStorage.getItem(storeKey)||'[]');
    extra=rows.filter(a=>Array.isArray(a)&&a.length===7&&names.includes(a[0])&&/^\d{4}-\d\d-\d\d$/.test(a[1])&&a[4]==='Local'&&[2,3,5,6].every(i=>Number.isFinite(a[i])));
  }catch{}
  wire();
  setup();
}
start().catch(err=>{console.error(err);$('content').textContent='Could not load the set log. Refresh to retry.'});
