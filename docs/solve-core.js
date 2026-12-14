'use strict';
if(typeof importScripts==='function')importScripts('cube.js');
// Sticker permutations are indexed by the original sticker. Positions are in the
// solver's starting frame. Whole-cube rotations are removed for stage detection.
const SolveCore=(()=>{
  const base=cubeFaces(3),identity=base.map((_,i)=>i);
  const coord=f=>f.p.join()+':'+f.normal.join();
  const lookup=new Map(base.map((f,i)=>[coord(f),i]));
  const centers=identity.filter(i=>base[i].p.every((v,k)=>v===base[i].normal[k]));
  const colorMap={'#ff9936':'o','#ed434f':'r','#fcfcff':'w','#ffdd36':'y','#3788ff':'b','#15c586':'g'};
  const hex=Object.fromEntries(Object.entries(colorMap).map(([k,v])=>[v,k]));
  const colors=base.map(f=>colorMap[f.color]);
  const opposite={w:'y',y:'w',g:'b',b:'g',r:'o',o:'r'};
  const pos=(p,n)=>lookup.get(p.join()+':'+n.join());
  const U=pos([0,1,0],[0,1,0]),F=pos([0,0,1],[0,0,1]);
  const outer=[...'UDRLFB'].flatMap(f=>[f,f+"'",f+'2']);
  const rotations=[...'xyz'].flatMap(f=>[f,f+"'",f+'2']);
  const isRot=m=>/^[xyz]/.test(m);
  const faceName=f=>['LR','DU','BF'][f.normal.findIndex(Boolean)][f.normal.includes(1)?1:0];
  const face=base.map(faceName);
  const norm=s=>{
    if(!s?.trim())return [];
    if(!/^[URFLDBurfdlbMESxyz2w'’′()\s]+$/.test(s))throw Error('3×3 회전 기호를 확인하세요.');
    const moves=readMoves(s,3);
    if(!moves||moves.some(m=>/^\d/.test(m.label)))throw Error('3×3 회전 기호와 길이를 확인하세요.');
    return moves.map(m=>m.label);
  };
  const inv=m=>m.endsWith('2')?m:m.endsWith("'")?m.slice(0,-1):m+"'";
  const inverse=path=>path.slice().reverse().map(inv);
  const cache=new Map();
  function perm(m){
    if(!cache.has(m)){
      const fs=cubeFaces(3);applyMove(fs,readMoves(m,3)[0]);
      cache.set(m,fs.map(f=>lookup.get(coord(f))));
    }
    return cache.get(m);
  }
  const compose=(a,b)=>a.map(x=>b[x]);
  const run=(s,path)=>path.reduce((p,m)=>compose(p,perm(m)),s);
  const solved=s=>s.every((x,i)=>x===i);
  const orientations=[{path:[],p:identity}];
  for(const o of orientations)for(const m of rotations){
    const p=compose(o.p,perm(m));
    if(!orientations.some(x=>x.p[U]===p[U]&&x.p[F]===p[F]))orientations.push({path:o.path.concat(m),p});
  }
  const orient=new Map(orientations.map(o=>[o.p[U]*54+o.p[F],run(identity,inverse(o.path))]));
  const align=s=>compose(s,orient.get(s[U]*54+s[F]));
  const orientation=(up,front)=>orientations.find(o=>colors[o.p[U]]===up&&colors[o.p[F]]===front).p;
  const scheme=(bottom,front)=>orientation(opposite[bottom],front).map(i=>colors[i]);
  function fromScramble(moves,bottom,front){
    const start=orientation('w','g'),final=orientation(opposite[bottom],front);
    const nameMap={};
    for(const i of centers)nameMap[face[i]]=face[final.indexOf(start[i])];
    if(moves.some(m=>!outer.includes(m)))throw Error('스크램블은 U D R L F B와 역회전, 2회전으로 입력하세요.');
    return run(identity,moves.map(m=>nameMap[m[0]]+m.slice(1)));
  }
  function stickers(s,scheme){
    return s.map((j,i)=>({p:base[j].p,normal:base[j].normal,color:hex[scheme[i]]}));
  }
  function faces(s,palette){
    const v=[];for(let i=0;i<54;i++)v[s[i]]=palette[i];return v;
  }
  // A scramble can be picked up in any of 24 poses after inspection.
  function poses(moves){
    return orientations.map(({p})=>{
      const palette=p.map(i=>colors[i]),bottom=opposite[palette[U]],front=palette[F];
      const state=fromScramble(moves,bottom,front);
      return {bottom,front,palette,state,visible:faces(state,palette)};
    });
  }
  function solvedPoses(options,path){
    const effect=run(identity,path);
    return options.filter(o=>solved(align(compose(o.state,effect))));
  }
  // Keep the moves and camera view unchanged. Re-index the stickers so the
  // chosen cross is D for CFOP scoring even when the solver held it elsewhere.
  function crossFrame(options,camera,path,selected=''){
    const choices=[],seen=new Set();
    for(const {p} of orientations){
      const bottom=opposite[camera.palette[p[U]]],front=camera.palette[p[F]];
      if(seen.has(bottom)||selected&&selected!==bottom)continue;
      seen.add(bottom);
      const ref=options.find(o=>o.bottom===bottom&&o.front===front);
      const actualStart=compose(ref.state,p);
      // Prefer a cross that stays solved through multiple pairs, not a
      // coincidental cross in a single intermediate position.
      let score=0,s=actualStart;
      for(const word of path||[]){
        if(!isRot(word))score+=Math.min(5,level(align(s)));
        s=compose(s,perm(word));
      }
      choices.push({ref,actualStart,score});
    }
    choices.sort((a,b)=>b.score-a.score);
    const best=choices[0];
    return {...best,uncertain:!selected&&(!path||best.score<4||best.score-choices[1].score<3)};
  }
  function scramble(){
    let result=[],axis=-1;
    const seed=crypto.getRandomValues(new Uint32Array(20));
    for(const n of seed){
      const axes=[0,1,2].filter(k=>k!==axis);
      axis=axes[n%axes.length];result.push(outer[axis*6+Math.floor(n/axes.length)%6]);
    }
    return result;
  }
  const cross=[],pairs=[];
  for(const sign of [-1,1]){
    cross.push(pos([sign,-1,0],[0,-1,0]),pos([0,-1,sign],[0,-1,0]));
    for(const z of [-1,1])pairs.push([pos([sign,-1,z],[0,-1,0]),pos([sign,0,z],[0,0,z])]);
  }
  const up=identity.filter(i=>face[i]==='U');
  const last=identity.filter(i=>base[i].p[1]===1);
  const pairMask=s=>pairs.reduce((n,p,k)=>p.every(i=>s[i]===i)?n|(1<<k):n,0);
  function finishedPairs(before,after,scheme){
    const added=pairMask(align(after))&~pairMask(align(before));
    return pairs.flatMap(([corner],i)=>{
      if(!(added&(1<<i)))return [];
      const [x,,z]=base[corner].p;
      return [[scheme[pos([x,0,0],[x,0,0])],scheme[pos([0,0,z],[0,0,z])]]];
    });
  }
  const madeCross=s=>cross.every(i=>s[i]===i);
  const madeOLL=s=>up.every(i=>face[s[i]]==='U');
  const ollKey=s=>up.map(i=>s[i]).sort((a,b)=>a-b).join();
  const pllKey=s=>last.map(i=>s[i]).join();
  const stageNames=['Cross','F2L 1','F2L 2','F2L 3','F2L 4','OLL','PLL'];
  function level(s){
    if(!madeCross(s))return 0;
    const p=pairMask(s);
    if(p!==15)return 1+[1,2,4,8].filter(k=>k&p).length;
    return solved(s)?7:madeOLL(s)?6:5;
  }
  const metric=path=>path.reduce((a,m)=>a+Number(!isRot(m)),0);
  const observable=[...outer,...rotations,...[...'rludfbMES'].flatMap(f=>[f,f+"'",f+'2'])];
  // Infer the missing transform between each prefix and the solved suffix,
  // allowing all 24 final orientations. A solved path is only a suggestion.
  function repairs(start,path){
    const candidates=new Map(observable.map(m=>[perm(m).join(),m]));
    candidates.set(identity.join(),'');
    const reverse=p=>{const q=[];p.forEach((j,i)=>q[j]=i);return q};
    const back=Array(path.length+1);back[path.length]=identity;
    for(let i=path.length-1;i>=0;i--)back[i]=compose(back[i+1],reverse(perm(path[i])));
    const out=[];
    let s=start;
    for(let i=0;i<=path.length;i++){
      const before=reverse(s);
      for(const {p} of orientations){
        const need=compose(before,p);
        for(const take of [0,1]){
          if(!back[i+take]||(!take&&path.length===500))continue;
          const word=candidates.get(compose(need,back[i+take]).join());
          if(word===undefined||!take&&!word||take&&word===path[i])continue;
          out.push({i,take,word});
        }
      }
      if(path[i])s=compose(s,perm(path[i]));
    }
    return out;
  }
  // Match short prefixes to reversed suffixes of a missing outer-turn run.
  // Outer moves leave the centers fixed, so the other recorded moves determine
  // the final rotation. A fingerprint only indexes candidates; verify all 54.
  let halves;
  function missingTurns(start,path){
    const inverseMap=p=>{const inv=[];p.forEach((j,i)=>inv[j]=i);return inv};
    const probes=[0,2,6,8,9,11,15,17];
    const key=(a,b=identity)=>{
      let hash=0;for(const i of probes)hash=54*hash+a[b[i]];
      return hash;
    };
    if(!halves){
      const first=outer.map(m=>[m]);
      const second=first.flatMap(([m])=>outer.filter(n=>n[0]!==m[0]).map(n=>[m,n]));
      halves=[first,second].map(paths=>{
        const buckets=new Map(),rows=[];
        for(const words of paths){
          const p=run(identity,words),id=key(p);
          if(!buckets.has(id))buckets.set(id,[]);
          const entry={words,p,reverse:inverseMap(p)};
          buckets.get(id).push(entry);rows.push(entry);
        }
        return {buckets,rows};
      });
    }
    const targets=[],back=Array(path.length+1);back[path.length]=identity;
    for(let i=path.length-1;i>=0;i--)back[i]=compose(back[i+1],inverseMap(perm(path[i])));
    const end=run(start,path),result=orientations.find(o=>o.p[U]===end[U]&&o.p[F]===end[F]).p;
    let before=start;
    for(let i=0;i<=path.length;i++){
      targets.push(compose(compose(inverseMap(before),result),back[i]));
      if(path[i])before=compose(before,perm(path[i]));
    }
    const out=[];
    for(let n=2;n<=4&&path.length+n<=500;n++){
      const left=halves[Math.floor(n/2)-1],right=halves[Math.ceil(n/2)-1];
      for(let i=0;i<targets.length;i++){
        const need=targets[i];
        for(const a of left.rows){
          const options=right.buckets.get(key(need,a.reverse));
          if(!options)continue;
          for(const b of options){
            if(a.words.at(-1)[0]===b.words[0][0])continue;
            if(a.p.every((j,k)=>b.p[j]===need[k]))out.push({i,word:a.words.concat(b.words).join(' '),take:0});
          }
        }
      }
      if(out.length)break;
    }
    return out;
  }
  function trace(start,path){
    let raw=start,stage=0;
    const ends=[],states=[],frames=[start];
    function visit(i){
      const s=align(raw),n=level(s);
      while(stage<n){ends[stage]=i;states[stage]=s;stage++}
    }
    visit(0);
    for(let i=0;i<path.length;i++){
      raw=compose(raw,perm(path[i]));frames.push(raw);visit(i+1);
    }
    const final=align(raw);
    const complete=solved(final);
    if(complete){ends[6]=path.length;states[6]=final}
    const stages=ends.map((end,k)=>{
      const a=ends[k-1]||0,part=path.slice(a,end);
      return {name:stageNames[k],start:a,end,moves:metric(part),turns:part.length-metric(part)};
    });
    return {complete,stages,frames,states,final};
  }
  const compact=path=>{
    const out=[];
    const stem=t=>t.replace(/[2']$/,'');
    const power=t=>t.endsWith("'")?3:t.endsWith('2')?2:1;
    for(const m of path){
      if(!out.length||stem(m)!==stem(out.at(-1))){out.push(m);continue}
      const total=(power(out.pop())+power(m))%4;
      if(total)out.push(stem(m)+['','','2',"'"][total]);
    }
    return out;
  };
  const edge=identity.filter(i=>base[i].p.filter(v=>v===0).length===1);
  const edgeIndex=base.map((_,i)=>edge.indexOf(i));
  const edgeMoves=outer.map(m=>edge.map(i=>edgeIndex[perm(m)[i]]));
  const pack=(a,b,c,d)=>((a*24+b)*24+c)*24+d;
  const code=s=>pack(...cross.map(i=>edgeIndex[s[i]]));
  let dist;
  function distances(){
    if(dist)return;
    dist=new Uint8Array(24**4);dist.fill(255);
    const queue=new Uint32Array(dist.length),root=code(identity);
    dist[root]=0;queue[0]=root;
    for(let a=0,b=1;a<b;a++){
      const state=queue[a],v=state%24,w=Math.floor(state/24)%24,x=Math.floor(state/576)%24,y=Math.floor(state/13824);
      for(const p of edgeMoves){
        const next=pack(p[y],p[x],p[w],p[v]);
        if(dist[next]!==255)continue;
        dist[next]=dist[state]+1;queue[b++]=next;
      }
    }
  }
  function crosses(start,max=5){
    distances();
    const paths=[];
    function visit(s,path){
      const d=dist[code(s)];
      if(!d){paths.push({s,path});return}
      for(const m of outer){
        const next=compose(s,perm(m));
        if(dist[code(next)]===d-1)visit(next,path.concat(m));
        if(paths.length>=max)return;
      }
    }
    visit(start,[]);return paths;
  }
  // A trigger and its inverse open and close just one slot. Shortest macro
  // routes are cached per target and locked slot mask (not global optima).
  const macros=['U',"U'",'U2'].map(m=>[m]);
  for(const f of [...'RLFB'])for(const a of [f,f+"'"])for(const u of ['U',"U'",'U2'])macros.push([a,u,inv(a)]);
  const operators=macros.map(path=>{const p=run(identity,path);return {path,p,mask:pairMask(p)}});
  const routes=new Map();
  const pairCode=(s,k)=>s[pairs[k][0]]*54+s[pairs[k][1]];
  function pairPath(s,k,mask){
    const key=k*16+mask;
    if(!routes.has(key)){
      const table=new Map(),root=pairCode(identity,k),queue=[root];
      table.set(root,[]);
      const ops=operators.filter(o=>(o.mask&mask)===mask);
      for(let size=0;queue.length;size++){
        const current=queue.splice(0);
        for(const v of current){
          const old=table.get(v);if(old.length!==size){queue.push(v);continue}
          for(const o of ops){
            const n=o.p[Math.floor(v/54)]*54+o.p[v%54];
            if(table.has(n)&&table.get(n).length<=old.length+o.path.length)continue;
            table.set(n,inverse(o.path).concat(old));queue.push(n);
          }
        }
      }
      routes.set(key,table);
    }
    return routes.get(key).get(pairCode(s,k));
  }
  const uTurns=[[],['U'],["U'"],['U2']];
  let lastTables;
  function lastLayer(data){
    if(lastTables)return lastTables;
    const oll=new Map(),pll=new Map();
    const add=(map,key,row)=>{
      const prev=map.get(key)||[];
      if(prev.some(a=>a.effect===row.effect&&a.cost<=row.cost))return;
      map.set(key,prev.filter(a=>a.effect!==row.effect).concat(row).sort((a,b)=>a.cost-b.cost).slice(0,7));
    };
    for(const id of ['OLL','PLL']){
      const isOLL=id==='OLL';
      for(const [caseId,algs] of [['',['']],...data[id]])for(const a of algs){
        const seq=readMoves(a,3)?.map(m=>m.label)||[];
        const forward=run(identity,seq);
        const rot=orientations.find(o=>o.p[forward[U]]===U&&o.p[forward[F]]===F);
        if(!rot)continue;
        const stable=seq.concat(rot.path);
        for(const before of uTurns)for(const after of (isOLL?[[]]:uTurns)){
          const path=before.concat(stable,after);
          const s=run(identity,inverse(path));
          if(!madeCross(s)||pairMask(s)!==15||(!isOLL&&!madeOLL(s)))continue;
          const key=isOLL?ollKey(s):pllKey(s);
          add(isOLL?oll:pll,key,{caseId,path,cost:metric(path),effect:isOLL?pllKey(s):''});
        }
      }
    }
    lastTables={oll,pll};return lastTables;
  }
  function finish(s,tables){
    const first=madeOLL(s)?[{caseId:'',path:[]}]:tables.oll.get(ollKey(s))||[];
    let best=null;
    for(const a of first){
      const after=run(s,a.path),p=tables.pll.get(pllKey(after))?.[0];
      if(!p)continue;
      const path=a.path.concat(p.path),cost=metric(path);
      if(!best||best.cost>cost)best={path,cost,ids:[a.caseId,p.caseId]};
    }
    return best;
  }
  function solve(start,data,actual,actualStart=start){
    const crossesFound=crosses(start),tables=lastLayer(data);
    let best=null,checked=0;
    const finishCache=new Map();
    function explore(s,path){
      const mask=pairMask(s);
      if(mask===15){
        const hash=pllKey(s);
        if(!finishCache.has(hash))finishCache.set(hash,finish(s,tables));
        const ll=finishCache.get(hash);if(!ll)return;
        const full=compact(path.concat(ll.path)),cost=metric(full);
        checked++;
        if(!best||cost<best.cost||cost===best.cost&&full.length<best.path.length){
          if(solved(run(start,full)))best={path:full,cost,ids:ll.ids};
        }
        return;
      }
      for(let k=0;k<4;k++)if(!(mask&(1<<k))){
        const seq=pairPath(s,k,mask);
        if(!seq)continue;
        const next=run(s,seq);
        if((pairMask(next)&mask)===mask&&pairMask(next)!==mask)explore(next,path.concat(compact(seq)));
      }
    }
    for(const root of crossesFound)explore(root.s,root.path);
    const result={best,checked,cross:crossesFound[0].path};
    if(actual){
      const t=trace(actualStart,actual);
      if(t.complete){
        const oll=t.states[4],pll=t.states[5];
        result.ids=[tables.oll.get(ollKey(oll))?.[0]?.caseId||'',tables.pll.get(pllKey(pll))?.[0]?.caseId||''];
      }
    }
    return result;
  }
  return {base,identity,outer,rotations,orientation,orientations,colors,opposite,scheme,perm,run,faces,stickers,compose,align,face,norm,isRot,metric,fromScramble,scramble,trace,level,solve,stageNames,centers,lastLayer,inverse,observable,repairs,finishedPairs,poses,solvedPoses,crossFrame,missingTurns};
})();
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
  self.onmessage=({data})=>{
    try{self.postMessage(SolveCore.solve(data.start,data.library,data.actual,data.actualStart))}
    catch(e){self.postMessage({error:e.message})}
  };
}
