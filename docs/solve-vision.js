'use strict';
// Three visible faces share seven corners. Camera coordinates are normalized
// to the uncropped video. All frames and calibration data stay on this device.
const SolveVision=(()=>{
  const C=SolveCore,fronts=['U','F','R'];
  const quads=[[4,2,0,1],[1,0,3,5],[0,2,6,3]];
  const slots=fronts.map((face,k)=>C.identity.filter(i=>C.face[i]===face).sort((a,b)=>{
    const u=C.base[a].p,v=C.base[b].p;
    return k===0?(u[2]-v[2]||u[0]-v[0]):(v[1]-u[1]||(k===1?u[0]-v[0]:v[2]-u[2]));
  }));
  const palette='wyrogb';
  const typical=[[237,237,237],[243,242,36],[220,28,45],[255,125,10],[18,187,86],[26,91,221]];
  function initial(w,h){
    const r=.38*Math.min(w,h);
    return [[.12,-.17],[-.94,-.56],[.94,-.61],[.12,.99],[-.10,-.99],[-.94,.55],[.94,.51]].map(([x,y])=>[.5+x*r/w,.5+y*r/h]);
  }
  function interp(corners,k,u,v){
    const [a,b,c,d]=quads[k].map(j=>corners[j]);
    return [0,1].map(i=>(a[i]*(1-u)+b[i]*u)*(1-v)+(d[i]*(1-u)+c[i]*u)*v);
  }
  function grid(corners,active){
    const cells=[];
    for(const k of active){
      slots[k].forEach((slot,j)=>{
        const x=(j%3+.5)/3,y=(Math.floor(j/3)+.5)/3;
        const [u,v]=interp(corners,k,x,y);
        const right=interp(corners,k,x+.08,y),below=interp(corners,k,x,y+.08);
        cells.push({slot,u,v,du:right[0]-u,dv:right[1]-v,eu:below[0]-u,ev:below[1]-v});
      });
    }
    return cells;
  }
  function overlay(canvas,corners,active,scheme,observed=null,selected=-1){
    const g=canvas.getContext('2d'),w=canvas.width,h=canvas.height,z=w/350;
    g.clearRect(0,0,w,h);
    g.lineJoin='round';
    const line=(a,b,thickness)=>{
      g.beginPath();g.moveTo(a[0]*w,a[1]*h);g.lineTo(b[0]*w,b[1]*h);
      g.strokeStyle='#051529af';g.lineWidth=(thickness+1.2)*z;g.stroke();
      g.strokeStyle='#ffffffcf';g.lineWidth=thickness*z;g.stroke();
    };
    for(const k of active){
      for(const t of [0,1/3,2/3,1]){
        line(interp(corners,k,t,0),interp(corners,k,t,1),.8);
        line(interp(corners,k,0,t),interp(corners,k,1,t),.8);
      }
    }
    for(const cell of grid(corners,active)){
      const code=observed?.[cell.slot];
      const color=code!==undefined?(code<0?'#888':palette[code]):C.centers.includes(cell.slot)?scheme[cell.slot]:null;
      if(!color)continue;
      g.beginPath();g.arc(cell.u*w,cell.v*h,(observed?3.1:6)*z,0,2*Math.PI);
      g.fillStyle=inks[color]||'#8592a5';g.fill();g.lineWidth=1.6*z;g.strokeStyle='#142337';g.stroke();
    }
    for(const i of new Set(active.flatMap(k=>quads[k]))){
      const [x,y]=corners[i];g.beginPath();g.arc(x*w,y*h,(i===selected?9:6)*z,0,2*Math.PI);
      g.fillStyle=i===selected?'#ffb944':'#3066ed';g.fill();g.lineWidth=2*z;g.strokeStyle='white';g.stroke();
    }
  }
  function hsv([r,g,b]){
    const max=Math.max(r,g,b),min=Math.min(r,g,b),span=max-min;
    const hue=span===0?0:max===r?(g-b)/span:max===g?2+(b-r)/span:4+(r-g)/span;
    return [(hue*60+360)%360,span/(max||1),max];
  }
  const hueDist=(a,b)=>Math.min(Math.abs(a-b),360-Math.abs(a-b));
  function classify(rgb,model){
    const [h,s,v]=hsv(rgb);
    if(v<43)return -1;
    if(s<Math.max(.20,model[0][1]+.08)&&v>90)return 0;
    if(s<.36)return -1;
    let best=Infinity,answer=-1;
    for(let i=1;i<6;i++){
      const cost=hueDist(h,model[i][0])/(i===4||i===5?1.5:1);
      if(cost<best){answer=i;best=cost}
    }
    if(best>32||answer===3&&s<.55)return -1;
    return answer;
  }
  function rgb(frame,x,y){
    const i=4*(Math.floor(y*frame.height)*frame.width+Math.floor(x*frame.width));
    if(x<0||x>=1||y<0||y>=1)return [0,0,0];
    return [frame.data[i],frame.data[i+1],frame.data[i+2]];
  }
  function modelFor(frame,grid,expected){
    const model=typical.map(hsv),picks=palette.split('').map(()=>[]);
    for(const {u,v,slot} of grid){
      const sample=rgb(frame,u,v),idx=palette.indexOf(expected[slot]),feature=hsv(sample);
      if(idx>0&&feature[1]>.45&&feature[2]>50&&hueDist(feature[0],model[idx][0])<25)picks[idx].push(feature);
      if(idx===0&&feature[1]<.30&&feature[2]>100)picks[0].push(feature);
    }
    for(let j=0;j<6;j++){
      const rows=picks[j];if(!rows.length)continue;
      rows.sort((a,b)=>a[0]-b[0]);model[j]=rows[Math.floor(rows.length/2)];
    }
    return model;
  }
  function sample(frame,grid,model){
    const sticker=new Int8Array(54).fill(-1),counts=new Uint8Array(6);
    let n=0;
    for(const {u,v,du,dv,eu,ev,slot} of grid){
      counts.fill(0);
      for(const sign of [-1,1]){
        for(const other of [-1,1]){
          const x=u+du*sign+eu*other,y=v+dv*sign+ev*other;
          const idx=classify(rgb(frame,x,y),model);if(idx>=0)counts[idx]++;
        }
      }
      const mid=classify(rgb(frame,u,v),model);if(mid>=0)counts[mid]++;
      const best=Math.max(...counts);
      if(best>=3){sticker[slot]=counts.indexOf(best);n++}
    }
    return {sticker,n};
  }
  function identify(frame,grid,poses){
    // Score all candidates against the same neutral color model. Only use
    // the winner to calibrate the phone's colors after a confident match.
    const neutral=sample(frame,grid,typical.map(hsv));
    const seen=grid.filter(({slot})=>neutral.sticker[slot]>=0);
    if(seen.length<5)return null;
    const ranked=poses.map(pose=>{
      let hits=0,score=0;
      for(const {slot} of seen){
        if(pose.visible[slot]===palette[neutral.sticker[slot]]){
          hits++;score+=C.centers.includes(slot)?2:1;
        }
      }
      return {pose,hits,score};
    }).sort((a,b)=>b.score-a.score);
    const best=ranked[0];
    if(best.hits<seen.length*.64||best.score-ranked[1].score<Math.max(2,seen.length*.14))return null;
    return best.pose;
  }
  function tracker(){
    let dx=0,dy=0,ds=1,angle=0;
    return (frame,points,active,model,enabled)=>{
      if(!enabled)return points;
      const cx=points.reduce((s,p)=>s+p[0],0)/7,cy=points.reduce((s,p)=>s+p[1],0)/7,ratio=frame.width/frame.height;
      const original=grid(points,active);
      function transform(u,v,x,y,s,a){
        const co=Math.cos(a)*s,si=Math.sin(a)*s;
        return [cx+x+(u-cx)*co-(v-cy)/ratio*si,cy+y+(v-cy)*co+(u-cx)*ratio*si];
      }
      function cost(x,y,s,a){
        let result=0;
        for(const {u,v,du,dv,eu,ev} of original){
          const [r,g,b]=rgb(frame,...transform(u,v,x,y,s,a));
          const h=Math.max(r,g,b);
          if(h<58){result+=2;continue}
          if(Math.max(r,b,g)-Math.min(r,b,g)<45&&h<130)result+=1;
          for(const t of [-1,1]){
            const [rr,gg,bb]=rgb(frame,...transform(u+du*t,v+dv*t,x,y,s,a));
            const [r2,g2,b2]=rgb(frame,...transform(u+eu*t,v+ev*t,x,y,s,a));
            result+=Math.min(1,(Math.abs(rr-r)+Math.abs(gg-g)+Math.abs(bb-b))/170);
            result+=Math.min(1,(Math.abs(r2-r)+Math.abs(g2-g)+Math.abs(b2-b))/170);
          }
        }
        return result+4*(Math.hypot(x,y)+Math.abs(s-1)+Math.abs(a));
      }
      let best=cost(dx,dy,ds,angle),next=[dx,dy,ds,angle];
      for(const sign of [-1,1])for(const size of [.012,.032]){
        for(const cand of [[dx+sign*size,dy,ds,angle],[dx,dy+size*sign*ratio,ds,angle],[dx,dy,ds+size*sign,angle],[dx,dy,ds,angle+size*sign]]){
          if(Math.abs(cand[0])>.24||Math.abs(cand[1])>.24||Math.abs(cand[2]-1)>.25||Math.abs(cand[3])>.4)continue;
          const value=cost(...cand)+.35;
          if(value<best){next=cand;best=value}
        }
      }
      [dx,dy,ds,angle]=next;
      return points.map(([u,v])=>transform(u,v,...next));
    };
  }
  // Score legal next states against visible stickers. Keep alternate paths
  // through partial occlusion instead of turning every noisy frame into a move.
  function decoder(start,scheme,visible,initial=[],seedTime=0){
    const slots=grid(initialGrid,visible).map(c=>c.slot);
    const state=Uint8Array.from(C.faces(start,scheme),x=>palette.indexOf(x));
    const moves=C.observable.map(word=>{
      const p=C.perm(word),map=p.map((_,i)=>p.indexOf(i));
      return {word,map,cost:C.isRot(word)?2.3:word[0]===word[0].toLowerCase()||'MES'.includes(word[0])?2.35:1.9};
    });
    const root={state,events:initial,cost:0,last:seedTime};
    const singles=new Map(C.observable.map(m=>[C.perm(m).join(),m]));
    singles.set(C.identity.join(),'');
    const pairs=new Map();
    // Partial turns can look like two separate moves. Merge only near-simultaneous
    // observations with exactly the same 54-sticker effect as a single turn.
    function append(events,m,t,uncertain){
      const prev=events.at(-1);
      if(events.length>initial.length&&t-(prev.since??prev.t)<=.145){
        const key=prev.m+' '+m;
        if(!pairs.has(key))pairs.set(key,singles.get(C.compose(C.perm(prev.m),C.perm(m)).join()));
        const single=pairs.get(key);
        if(single!==undefined){
          const out=events.slice(0,-1);
          if(single)out.push({m:single,t,q:true,since:prev.since??prev.t});
          return out;
        }
      }
      return events.concat({m,t,q:uncertain});
    }
    let beam=[root],prevTime=-1,samples=0,used=0,accepted=0,poor=0,bestFit=0,missing=[];
    let previous;
    function reject(t){
      poor++;
      if(!missing.length||t-missing.at(-1)>.5)missing.push(t);
    }
    function feed(sticker,t){
      if(t<=prevTime+.005)return;
      const interval=t-prevTime;
      prevTime=t;samples++;
      // Ignore stickers in transit or briefly covered by a finger.
      const seen=slots.filter(i=>sticker[i]>=0&&(!previous||interval>.065||sticker[i]===previous[i]));
      previous=sticker;
      if(seen.length<Math.max(5,slots.length*.43))return reject(t);
      used++;
      const candidates=[];
      for(const node of beam){
        let stay=0;
        for(const i of seen)if(node.state[i]!==sticker[i])stay++;
        candidates.push({node,op:null,bad:stay,score:node.cost+stay,improve:0});
        if(!stay||t-node.last<.026)continue;
        for(const op of moves){
          let bad=0;
          for(const i of seen){
            if(node.state[op.map[i]]!==sticker[i])bad++;
            if(bad>stay+1)break;
          }
          if(bad<=stay-2)candidates.push({node,op,bad,score:node.cost+bad+op.cost,improve:stay-bad});
        }
      }
      candidates.sort((a,b)=>a.score-b.score);
      const winner=candidates[0],fit=1-winner.bad/seen.length;
      bestFit=Math.max(bestFit,fit);
      if(fit<(visible.length===1 ? .80 : .64))return reject(t);
      accepted++;
      const next=[],keys=new Set();
      for(const {node,op,bad,score,improve} of candidates){
        if(score>winner.score+5.5)break;
        const s=op?node.state.map((_,i)=>node.state[op.map[i]]):node.state;
        const key=s.join('');
        if(keys.has(key))continue;
        keys.add(key);
        const gap=(candidates[1]?.score??Infinity)-winner.score;
        const unsure=visible.length===1||bad>seen.length*.13||improve<4||gap<.8||seen.length<slots.length*.75||score>winner.score;
        const events=op?append(node.events,op.word,Math.round(t*1000)/1000,unsure):node.events;
        next.push({state:s,events,cost:Math.min(5.5,(score-winner.score)*.94),last:op?t:node.last});
        if(next.length>=10)break;
      }
      beam=next;
    }
    function output(){
      const best=beam[0];
      return {events:best.events,samples,accepted,used,poor,missing,bestFit};
    }
    return {feed,output};
  }
  const initialGrid=initial(300,300);
  return {palette,grid,initial,quads,overlay,modelFor,sample,tracker,decoder,identify};
})();
