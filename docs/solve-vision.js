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
  const typical=[[237,237,237],[243,242,36],[220,18,52],[255,106,10],[27,187,66],[26,91,221]];
  function initial(w,h){
    const r=.38*Math.min(w,h);
    return [[.12,-.17],[-.94,-.56],[.94,-.61],[.12,.99],[-.10,-.99],[-.94,.55],[.94,.51]].map(([x,y])=>[.5+x*r/w,.5+y*r/h]);
  }
  function turnGrid(points,active,dir,w,h){
    const turned=points.map(([u,v])=>dir===1?[1-v,u]:[v,1-u]);
    const order=faceOrder(turned,h,w),shift=[1,3,2].indexOf(order[1]);
    return {points:order.map(i=>turned[i]),active:active.map(k=>(k+3-shift)%3).sort(),order};
  }
  function faceOrder(turned,w,h){
    // Preserve manually aligned corners, cycling the three visible faces.
    const orders=[[0,1,2,3,4,5,6],[0,3,1,2,5,6,4],[0,2,3,1,6,4,5]];
    const axes=[[-.88,-.46],[.88,-.46],[0,1]];
    const scores=orders.map(order=>axes.reduce((n,[a,b],i)=>{
      const pt=turned[order[i+1]],dx=(pt[0]-turned[0][0])*w,dy=(pt[1]-turned[0][1])*h;
      return n+(a*dx+b*dy)/(Math.hypot(dx,dy)||1);
    },0));
    return orders[scores.indexOf(Math.max(...scores))];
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
      const color=code!==undefined?(code<0?'#888':palette[code]):null;
      if(!color)continue;
      g.beginPath();g.arc(cell.u*w,cell.v*h,5.1*z,0,2*Math.PI);
      g.fillStyle=inks[color]||'#384657';g.fill();g.lineWidth=1.5*z;g.strokeStyle='#172235';g.stroke();
      g.lineWidth=.65*z;g.strokeStyle='#fff';g.stroke();
      if(code<0){
        g.fillStyle='#fff';g.font='bold '+(8*z)+'px sans-serif';g.textAlign='center';g.textBaseline='middle';
        g.fillText('?',cell.u*w,cell.v*h);
      }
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
  const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
  // Read a small region, not a single potentially reflective or compressed pixel.
  function pointColor(frame,u,v){
    const channels=[[],[],[]],r=Math.max(1,Math.min(4,Math.floor(Math.min(frame.width,frame.height)/110)));
    for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++){
      const x=u+i/frame.width,y=v+j/frame.height;
      if(x<0||x>=1||y<0||y>=1)continue;
      rgb(frame,x,y).forEach((n,k)=>channels[k].push(n));
    }
    return channels[0].length?channels.map(median):[0,0,0];
  }
  function validProfile(raw){
    const data={};
    for(const c of palette){
      const a=raw?.[c];
      if(Array.isArray(a)&&a.length===3&&a.every(n=>Number.isInteger(n)&&n>=0&&n<=255)&&Math.max(...a)>=32)data[c]=a.slice();
    }
    return data;
  }
  function balance(color,gains){
    return hsv([color[0]*gains[0],color[1]*gains[1],color[2]*gains[2]]);
  }
  function makeModel(profile={},frame=null,cells=null){
    const fixed=validProfile(profile);
    let white=fixed.w;
    if(!white&&frame&&cells?.length>=9){
      // Neutral stickers under the same light form a low-saturation group.
      // Use it only when there is a distinct gap to the colored stickers.
      const rows=cells.map(c=>rgb(frame,c.u,c.v)).map(color=>({color,hsv:hsv(color)}))
        .filter(r=>r.hsv[2]>=52).sort((a,b)=>a.hsv[1]-b.hsv[1]);
      if(rows.length>=7){
        const low=rows.filter(r=>r.hsv[1]<=Math.min(.39,rows[0].hsv[1]+.095));
        if(low.length>=2&&low.length<=rows.length*.45&&rows[low.length].hsv[1]-low.at(-1).hsv[1]>.09){
          white=[0,1,2].map(i=>median(low.map(r=>r.color[i]/r.hsv[2])));
        }
      }
    }
    const gains=white?white.map(n=>Math.min(1.8,Math.max(...white)/Math.max(.01,n))):[1,1,1];
    const refs=typical.map((base,i)=>fixed[palette[i]]?balance(fixed[palette[i]],gains):hsv(base));
    return {gains,refs,fixed};
  }
  function classify(color,model){
    const [h,s,v]=balance(color,model.gains);
    if(v<32)return -1;
    const {refs,fixed}=model;
    const whiteMax=Math.min(.23,Math.max(.15,refs[0][1]+.11));
    if(s<whiteMax)return v>(fixed.w?Math.min(56,refs[0][2]*.53):49)?0:-1;
    let best=Infinity,second=Infinity,answer=-1;
    for(let i=1;i<6;i++){
      const [h0,s0,v0]=refs[i],manual=!!fixed[palette[i]];
      const hue=hueDist(h,h0)/(i>=4?1.48:1);
      const cost=hue+Math.abs(s-s0)*(manual?17:2)+Math.abs(Math.log(v/v0))*(manual?4:1);
      if(cost<best){second=best;best=cost;answer=i}
      else if(cost<second)second=cost;
    }
    const manual=!!fixed[palette[answer]];
    if(best>31||second-best<1.1)return -1;
    if(!manual&&s<.17)return -1;
    // Low-chroma warm regions often belong to the fingers, not a sticker.
    if(h<40&&s<.63&&!manual&&(answer===2||answer===3)&&refs[answer][1]>.6)return -1;
    return answer;
  }
  function rgb(frame,x,y){
    const i=4*(Math.floor(y*frame.height)*frame.width+Math.floor(x*frame.width));
    if(x<0||x>=1||y<0||y>=1)return [0,0,0];
    return [frame.data[i],frame.data[i+1],frame.data[i+2]];
  }
  function modelFor(frame,grid,expected,profile={}){
    const model=makeModel(profile,frame,grid),picks=palette.split('').map(()=>[]);
    for(const {u,v,slot} of grid){
      const idx=palette.indexOf(expected[slot]);
      if(idx<=0||model.fixed[palette[idx]])continue;
      const sample=pointColor(frame,u,v),feature=balance(sample,model.gains);
      if(feature[1]>.23&&feature[2]>39&&hueDist(feature[0],model.refs[idx][0])<32)picks[idx].push(feature);
    }
    for(let j=1;j<6;j++){
      const rows=picks[j];if(!rows.length)continue;
      const nearest=rows.slice().sort((a,b)=>rows.reduce((n,r)=>n+hueDist(a[0],r[0])-hueDist(b[0],r[0]),0))[0];
      if(rows.filter(r=>hueDist(r[0],nearest[0])<=10).length>=2)model.refs[j]=nearest;
    }
    return model;
  }
  function sample(frame,grid,model){
    const sticker=new Int8Array(54).fill(-1),counts=new Uint8Array(6),strength=new Float32Array(6);
    let n=0;
    for(const {u,v,du,dv,eu,ev,slot} of grid){
      counts.fill(0);strength.fill(0);
      for(const sign of [-1,0,1]){
        for(const other of [-1,0,1]){
          const x=u+du*sign+eu*other,y=v+dv*sign+ev*other;
          const col=rgb(frame,x,y),idx=classify(col,model);
          if(idx<0)continue;
          counts[idx]++;
          const chroma=(Math.max(...col)-Math.min(...col))/Math.max(...col);
          strength[idx]+=idx?1+Math.min(1,chroma*2.4):chroma<.09?1.25:.68;
        }
      }
      const best=Math.max(...strength),idx=strength.indexOf(best);
      if(counts[idx]>=3&&best>=3.3){sticker[slot]=idx;n++}
    }
    return {sticker,n};
  }
  function identify(frame,grid,poses,profile={}){
    // Score all candidates against the same neutral color model. Only use
    // the winner to calibrate the phone's colors after a confident match.
    const neutral=sample(frame,grid,makeModel(profile,frame,grid));
    const seen=grid.filter(({slot})=>neutral.sticker[slot]>=0);
    if(seen.length<5||new Set(seen.map(c=>neutral.sticker[c.slot])).size<3)return null;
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
  function visibleFaces(frame,points,active,profile={}){
    const cells=grid(points,active),a=sample(frame,cells,makeModel(profile,frame,cells));
    const counts=active.map((face,j)=>{
      const codes=cells.slice(j*9,j*9+9).map(c=>a.sticker[c.slot]).filter(i=>i>=0);
      return {face,n:codes.length,colors:new Set(codes).size};
    });
    // Only exclude a clearly unreadable face when another has real detail.
    const strong=counts.some(c=>c.n>=6&&c.colors>=3);
    const kept=counts.filter(c=>!strong||c.n>=4).map(c=>c.face);
    return {active:kept,ignored:active.filter(f=>!kept.includes(f)),counts};
  }
  // Fit a three-face projection to the known scrambled pattern, then check
  // actual sticker areas. A weak fit must not replace manually placed points.
  function locate(frame,poses,profile={}){
    const {width:w,height:h}=frame,d=Math.min(w,h),model=makeModel(profile);
    const codes=new Int8Array(w*h).fill(-2),all=[0,1,2],cells=grid(initial(1,1),all);
    const votes=cells.map(({slot})=>Array.from(palette,c=>poses.flatMap((o,i)=>o.visible[slot]===c?[i]:[])));
    const counts=new Uint8Array(poses.length),top=[];
    function search(template,angle,size){
      const scale=size*d,cos=Math.cos(angle)*scale,sin=Math.sin(angle)*scale;
      const project=([a,b])=>[(a-.5)*cos-(b-.5)*sin,(a-.5)*sin+(b-.5)*cos];
      const offsets=grid(template,all).map(({u,v})=>project([u,v]));
      const step=Math.max(6,scale*.059);
      for(let y=h/2-Math.floor((h/2-scale*.28)/step)*step;y<h-scale*.28;y+=step){
        for(let x=w/2-Math.floor((w/2-scale*.28)/step)*step;x<w-scale*.28;x+=step){
          counts.fill(0);
          let high=0;
          for(let j=0;j<27;j++){
            const u=(x+offsets[j][0])|0,v=(y+offsets[j][1])|0;
            if(u<0||v<0||u>=w||v>=h)continue;
            const at=v*w+u;
            if(codes[at]===-2)codes[at]=classify(rgb(frame,(u+.5)/w,(v+.5)/h),model);
            if(codes[at]<0)continue;
            for(const i of votes[j][codes[at]])high=Math.max(high,++counts[i]);
          }
          if(high<14||top.length>=10&&high<=top.at(-1).high)continue;
          const points=template.map(p=>{const [a,b]=project(p);return [(x+a)/w,(y+b)/h]});
          top.push({points,high});top.sort((a,b)=>b.high-a.high);top.length=Math.min(10,top.length);
        }
      }
    }
    const templates=[initial(1,1),[[.66,.35],[.12,.22],[.88,.20],[.66,.88],[.34,.07],[.12,.75],[.88,.73]]];
    for(const size of [1,.8,.64,.51,.4,1.18])for(const shape of templates)for(const angle of [0,.17,-.17])search(shape,angle,size);
    let best=null;
    for(const {points} of top){
      const g=grid(points,all),pose=identify(frame,g,poses,profile);
      if(!pose)continue;
      const obs=sample(frame,g,makeModel(profile,frame,g));
      const hits=g.filter(c=>palette[obs.sticker[c.slot]]===pose.visible[c.slot]).length;
      if(hits>=15&&hits>=obs.n*.72&&(!best||hits>best.hits))best={points,pose,hits};
    }
    return best;
  }
  function stickerCenters(frame,profile){
    const {width:w,height:h}=frame,model=makeModel(profile);
    const d=Math.min(w,h),mask=new Int8Array(w*h),queue=new Int32Array(w*h);
    for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
      const color=rgb(frame,(x+.5)/w,(y+.5)/h);
      const v=Math.max(...color);
      if(v<65)continue;
      const n=classify(color,model);
      if(n>=0&&(n||v>=120))mask[y*w+x]=n+1;
    }
    const found=[],offset=[1,-1,w,-w];
    for(let i=w;i<mask.length-w;i++){
      const value=mask[i];
      if(!value)continue;
      let n=1,sx=0,sy=0,x0=w,y0=h,x1=0,y1=0;
      queue[0]=i;mask[i]=0;
      for(let j=0;j<n;j++){
        const at=queue[j],x=at%w,y=Math.floor(at/w);
        sx+=x;sy+=y;
        x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
        for(const delta of offset){
          const next=at+delta;
          if(mask[next]===value){queue[n++]=next;mask[next]=0}
        }
      }
      const a=x1-x0+1,b=y1-y0+1;
      if(n<Math.max(20,d*d*.00035)||n>d*d*.055||n<a*b*.37||a>2.8*b||b>2.8*a)continue;
      found.push({x:sx/n+.5,y:sy/n+.5,n,c:value-1});
    }
    return found.sort((a,b)=>b.n-a.n).slice(0,80);
  }
  // Search for a regular 3x3 arrangement of colored patches. A sticker
  // can be partially covered or split by glare, including the center logo.
  function faceLattice(frame,profile){
    const items=stickerCenters(frame,profile);
    let best=null;
    for(const p of items){
      const nearby=items.filter(q=>{
        const dd=(q.x-p.x)**2+(q.y-p.y)**2;
        return dd>p.n*.56&&dd<Math.min(frame.height,frame.width)**2*.09&&dd<Math.max(p.n,q.n)*10;
      }).slice(0,16);
      for(const a of nearby)for(const b of nearby){
        const ax=a.x-p.x,ay=a.y-p.y,bx=b.x-p.x,by=b.y-p.y;
        const area=ax*by-ay*bx;
        if(area<=0||area<Math.abs(ax*bx+ay*by)*1.3||area>p.n*7||area<p.n*.8)continue;
        const u=ax*ax+ay*ay,v=bx*bx+by*by;
        if(u>v*3||v>u*3)continue;
        for(const di of [0,-1])for(const dj of [0,-1]){
          const hits=Array(9);
          for(const q of items){
            if(q.n<area*.14||q.n>area*2.1)continue;
            const dx=q.x-p.x,dy=q.y-p.y;
            const r=(dx*by-dy*bx)/area,s=(dy*ax-dx*ay)/area;
            const i=Math.round(r)+di,j=Math.round(s)+dj;
            if(Math.abs(i)>1||Math.abs(j)>1)continue;
            const error=Math.hypot(r-i+di,s-j+dj),k=4+i+3*j;
            if(error>.32||hits[k]&&hits[k].error<=error)continue;
            hits[k]={q,error};
          }
          const seen=hits.filter(Boolean);
          if(seen.length<6||new Set(seen.map(t=>t.q.c)).size<3)continue;
          const edge=(i,j)=>{
            const u=(p.x+(i-di)*ax+(j-dj)*bx)/frame.width,v=(p.y+(i-di)*ay+(j-dj)*by)/frame.height;
            return Math.max(...rgb(frame,u,v));
          };
          let contrast=0;
          for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
            const center=edge(i,j);
            for(const dx of [-.49,.49])contrast+=Math.max(-40,Math.min(120,center-edge(i+dx,j)))+Math.max(-40,Math.min(120,center-edge(i,j+dx)));
          }
          const score=contrast/245+seen.reduce((s,t)=>s+1-t.error*1.4,0);
          if(best&&score<=best.score)continue;
          best={x:p.x-di*ax-dj*bx,y:p.y-di*ay-dj*by,ax,ay,bx,by,score};
        }
      }
    }
    return best?.score>=7.1?best:null;
  }
  // Fit perspective at the four corners using contrast along the grid.
  function alignFace(frame,points){
    const {width:w,height:h}=frame,indices=quads[0];
    const level=(u,v)=>{const [x,y]=interp(points,0,u/3,v/3);return Math.max(...rgb(frame,x,y))};
    function score(){
      let sum=0;
      for(let i=.5;i<3;i++)for(let j=.5;j<3;j++){
        for(const d of [-1,1])for(const t of [-.2,0,.2]){
          sum+=level(i+d*.24,j+t)-level(i+d*.49,j+t);
          sum+=level(i+t,j+d*.24)-level(i+t,j+d*.49);
        }
      }
      return sum;
    }
    let high=score();
    const size=Math.hypot((points[4][0]-points[0][0])*w,(points[4][1]-points[0][1])*h);
    for(const step of [.07,.04,.02,.01])for(const i of indices){
      const [u,v]=points[i];
      let pos=points[i];
      for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
        if(a===0&&b===0)continue;
        points[i]=[u+size*step*a/w,v+size*step*b/h];
        const value=score();
        if(value>high+25){high=value;pos=points[i]}
      }
      points[i]=pos;
    }
  }
  function suggest(frame,profile={}){
    const fit=faceLattice(frame,profile);
    if(!fit)return;
    let {x,y,ax,ay,bx,by}=fit;
    if(ax*bx+ay*by>0)[ax,ay,bx,by]=[bx,by,-ax,-ay];
    const {width:w,height:h}=frame;
    const len=Math.sqrt((ax*ax+ay*ay+bx*bx+by*by)/2);
    let best=null;
    // Either of two opposite corners can be closest to the camera. Infer
    // the third axis from neighboring sticker evidence, keeping it editable.
    for(const sign of [1,-1]){
      const u=sign*ax,v=sign*ay,r=sign*bx,s=sign*by;
      const cx=x-1.5*(u+r),cy=y-1.5*(v+s);
      const base=[[0,0],[u,v],[r,s],[0,0],[u+r,v+s]].map(([a,b])=>[(cx+3*a)/w,(cy+3*b)/h]);
      alignFace(frame,base);
      for(const t of [1,.55,1.8])for(const depth of [.72,.52,.93]){
        const scale=-len*depth/Math.hypot(u+t*r,v+t*s);
        const dx=(u+t*r)*scale,dy=(v+t*s)*scale;
        const pts=base.slice();
        for(let i=0;i<3;i++)pts[[3,5,6][i]]=[base[i][0]+3*dx/w,base[i][1]+3*dy/h];
        if(pts.some(([a,b])=>a<0||a>1||b<0||b>1))continue;
        const order=faceOrder(pts,w,h);
        const points=order.map(i=>pts[i]),primary=order.indexOf(4)-4;
        const {counts}=visibleFaces(frame,points,[0,1,2],profile);
        if(counts[primary].n<6||counts[primary].colors<3)continue;
        const active=counts.filter(c=>c.face===primary||c.n>=4&&c.colors>=3).map(c=>c.face);
        let score=-Math.abs(depth-.7);
        for(const c of counts){
          if(c.face===primary||c.colors<2)continue;
          const cells=grid(points,[c.face]),m=makeModel(profile,frame,cells);
          const codes=sample(frame,cells,m).sticker;
          let quality=0;
          for(const t of cells){
            const idx=codes[t.slot];
            if(idx<0)continue;
            for(const [du,dv] of [[t.du,t.dv],[t.eu,t.ev]])for(const sign of [-1,1]){
              const inside=rgb(frame,t.u+du*sign,t.v+dv*sign);
              const edge=rgb(frame,t.u+du*sign*2,t.v+dv*sign*2);
              quality+=Math.min(1,(Math.max(...inside)-Math.max(...edge))/90)+(classify(inside,m)===idx ? .45 : -.5);
            }
          }
          score+=c.colors+quality*.45;
        }
        if(!best||score>best.score)best={points,active,score,primary};
      }
    }
    return best;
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
  // Undo possible turns on the visible stickers after a gap. Test them against
  // the earlier full cube, keeping distinct hidden states for later frames.
  function bridge(before,after,seen,ops,depth){
    if(seen.length<12)return [];
    const centers=seen.filter(i=>C.centers.includes(i));
    if(centers.length<2)return [];
    const outer=ops.slice(0,C.outer.length);
    const rotation=[{map:C.identity,word:''},...ops.filter(o=>C.isRot(o.word))].find(o=>
      centers.every(i=>before[o.map[i]]===after[i]));
    if(!rotation)return [];
    const visible=seen.filter(i=>!C.centers.includes(i));
    const target=visible.map(i=>after[i]);
    const levels=Array.from({length:depth+1},()=>new Uint8Array(visible.length));
    levels[0].set(visible.map(i=>rotation.map[i]));
    const rev=[],hits=[],unique=new Set();
    let best=seen.length>=20?1:0;
    function visit(k,limit,prev){
      const current=levels[k];
      if(k===limit){
        let bad=0;
        for(let i=0;i<current.length;i++)if(before[current[i]]!==target[i]&&++bad>best)return;
        const steps=rev.slice().reverse();
        if(rotation.word)steps.push(rotation);
        if(bad<best){hits.length=0;unique.clear();best=bad}
        if(hits.length>=6)return;
        let state=before;
        for(const op of steps)state=state.map((_,i)=>state[op.map[i]]);
        const key=state.join('');
        if(!unique.has(key)){unique.add(key);hits.push({state,words:steps.map(o=>o.word),bad})}
        return;
      }
      const next=levels[k+1];
      for(let n=0;n<outer.length;n++){
        const face=Math.floor(n/3);
        if(face===prev||face%2===1&&face===prev+1)continue;
        const op=outer[n];
        for(let i=0;i<next.length;i++)next[i]=op.map[current[i]];
        rev.push(op);visit(k+1,limit,face);rev.pop();
      }
    }
    for(let n=0;n<=depth-Number(!!rotation.word);n++){
      visit(0,n,-3);
      if(hits.length&&best===0)break;
    }
    return hits;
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
      if(events.length>initial.length&&!prev.gap&&t-(prev.since??prev.t)<=.145){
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
    let previous,anchor={node:root,t:seedTime},lost=false,lastSearch=-1;
    function reject(t){
      poor++;
      lost=true;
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
      const dt=t-anchor.t;
      if(interval>.13&&samples>1)lost=true;
      if(lost&&dt>=.075&&dt<2.5&&t-lastSearch>.085&&seen.length>=Math.max(12,slots.length*.60)){
        lastSearch=t;
        const matches=bridge(anchor.node.state,sticker,seen,moves,Math.min(4,1+Math.floor(dt*12)));
        if(matches.length){
          const prior=anchor.node.events;
          beam=matches.map(({state,words},j)=>{
            const inferred=words.map((m,i)=>({
              m,t:Math.round((anchor.t+dt*(i+1)/words.length)*1000)/1000,q:true,gap:true
            }));
            return {state,events:prior.concat(inferred),cost:j*.1,last:words.length?t:anchor.node.last};
          }).filter(node=>node.events.length<=500);
          if(!beam.length)beam=[anchor.node];
          accepted++;lost=false;anchor={node:beam[0],t};return;
        }
      }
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
      if(winner.bad===0&&seen.length>=Math.max(5,slots.length*.68)){
        anchor={node:beam[0],t};lost=false;
      }
    }
    function output(){
      const best=beam[0];
      return {events:best.events,samples,accepted,used,poor,missing,bestFit};
    }
    return {feed,output};
  }
  const initialGrid=initial(300,300);
  return {palette,grid,initial,quads,overlay,modelFor,sample,tracker,decoder,identify,locate,pointColor,makeModel,validProfile,classify,turnGrid,visibleFaces,suggest};
})();
