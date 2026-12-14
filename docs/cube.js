'use strict';
// Coordinates increase towards the right, top and front. One unit is one cubie.
const faceAxes={R:[0,1],L:[0,-1],U:[1,1],D:[1,-1],F:[2,1],B:[2,-1],M:[0,-1],E:[1,-1],S:[2,1],x:[0,1],y:[1,1],z:[2,1]};
const cubeNotation=/^([2-6]?)([RUFLDBrufldbMESxyz])(w?)([23]?)(\'?)/;
// Some records contain the abbreviated label immediately followed by the full sequence.
function expandedNotation(source){
  if(!source.includes('Parity Alg'))return source;
  const pattern=/Parity Alg \(([^)]+)\)/g;
  const labels=[...source.matchAll(pattern)];
  if(!labels.length)return source;
  // In the expanded form each named inner turn occurs three times,
  // separated by the corresponding upper face turns and spaces.
  const delta=labels.reduce((d,[label,term])=>d+3*term.length+' U2  Uw2  Uw2'.length-label.length,0);
  const split=(source.length-delta)/2;
  const moves=source.slice(split);
  return split>0&&Number.isInteger(split)&&!moves.includes('Parity Alg')&&
    source.slice(0,split).replace(pattern,'').split(' ').filter(Boolean).every(x=>moves.includes(x))?moves:source;
}
function readMoves(source,n,mirror=false){
  const s=expandedNotation(source.trim()).replace(/[’′]/g,"'").replace(/[()\s]/g,' ');
  const moves=[];
  for(let i=0;i<s.length;){
    if(s[i]===' '){i++;continue}
    const match=s.slice(i).match(cubeNotation);
    if(!match||moves.length>=500)return null;
    let [word,layer,face,w,power,prime]=match;
    i+=word.length;
    if(mirror){
      face=({R:'L',L:'R',r:'l',l:'r'})[face]||face;
      if(face!=='M'&&face!=='x')prime=prime?'':"'";
    }
    const amount=Number(power||1)*(prime?-1:1);
    const turns=Math.abs(amount)===3?-Math.sign(amount):amount;
    const slice='MES'.includes(face),whole='xyz'.includes(face);
    if((slice||whole)&&(layer||w)||slice&&n<3)return null;
    const wide=w||'rufldb'.includes(face);
    const [axis,side]=faceAxes[whole?face:face.toUpperCase()];
    const depth=Number(layer||(wide?2:1));
    if(depth>n)return null;
    const outer=(n-1)/2;
    const applies=p=>{
      const index=outer-side*p[axis];
      if(whole)return true;
      if(slice)return index>0&&index<n-1;
      return wide?index<depth:index===depth-1;
    };
    moves.push({axis,applies,quarter:-side*turns,label:layer+face+w+(Math.abs(turns)===2?'2':turns<0?"'":'')});
  }
  return moves.length?moves:null;
}
function rotatePoint(p,axis,angle){
  const a=(axis+1)%3,b=(axis+2)%3,c=Math.cos(angle),s=Math.sin(angle),q=p.slice();
  q[a]=c*p[a]-s*p[b];q[b]=s*p[a]+c*p[b];return q;
}
function cubeFaces(n){
  const palette=[['#ed434f','#ff9936'],['#fcfcff','#ffdd36'],['#3788ff','#15c586']];
  const faces=[],h=(n-1)/2;
  for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){
    const normal=[0,0,0];normal[axis]=sign;
    for(let i=0;i<n;i++)for(let j=0;j<n;j++){
      const p=[0,0,0];p[axis]=sign*h;p[(axis+1)%3]=i-h;p[(axis+2)%3]=j-h;
      faces.push({p,normal,color:palette[axis][sign>0?1:0]});
    }
  }
  return faces;
}
function applyMove(faces,move,direction=1){
  const turn=p=>rotatePoint(p,move.axis,direction*move.quarter*Math.PI/2).map(x=>Math.round(x*2)/2);
  for(const f of faces)if(move.applies(f.p)){f.p=turn(f.p);f.normal=turn(f.normal)}
}
function setupFaces(n,moves){
  const faces=cubeFaces(n);
  for(let i=moves.length-1;i>=0;i--)applyMove(faces,moves[i],-1);
  return faces;
}
// Mark whole pieces once, before playback. As a layer turns, each sticker carries
// its display color with it. The actual puzzle colors stay available for grading.
function playerColors(faces,mode){
  const yellow='#ffdd36';
  const pieces=new Set(faces.filter(f=>f.color===yellow).map(f=>f.p.join()));
  for(const f of faces){
    const dim=pieces.has(f.p.join())&&(mode==='F2L'||mode==='OLL'&&f.color!==yellow);
    f.displayColor=dim?'#a4adba':f.color;
  }
}
function paintCube(canvas,n,faces,yaw,pitch,move=null,amount=0,hits=null){
  const ctx=canvas.getContext('2d'),size=canvas.width,scale=size/(n*1.93),polygons=[];
  const project=p=>rotatePoint(rotatePoint(p,1,yaw),0,pitch);
  const angle=move?move.quarter*amount*Math.PI/2:0;
  function surface(p,normal,color){
    const moving=move?.applies(p);
    const transform=q=>project(moving?rotatePoint(q,move.axis,angle):q);
    if(transform(normal)[2]<0.0001)return;
    const axis=normal.findIndex(x=>x!==0);
    const points=[[1,1],[1,-1],[-1,-1],[-1,1]].map(([i,j])=>{
      const q=p.slice();q[axis]+=normal[axis]*0.5;
      q[(axis+1)%3]+=i*0.5;q[(axis+2)%3]+=j*0.5;
      return transform(q);
    });
    polygons.push({points,color,p,normal,z:points.reduce((v,q)=>v+q[2],0)/4});
  }
  // Cover the two cut faces exposed while a layer is turning.
  if(move){
    const h=(n-1)/2,axis=move.axis;
    for(let k=1;k<n;k++){
      const a=[0,0,0],b=[0,0,0];a[axis]=k-1-h;b[axis]=k-h;
      if(move.applies(a)===move.applies(b))continue;
      for(let i=0;i<n;i++)for(let j=0;j<n;j++)for(const sign of [1,-1]){
        const p=(sign===1?a:b).slice(),normal=[0,0,0];normal[axis]=sign;
        p[(axis+1)%3]=i-h;p[(axis+2)%3]=j-h;surface(p,normal,'#172235');
      }
    }
  }
  for(const {p,normal,color,displayColor} of faces)surface(p,normal,displayColor||color);
  ctx.clearRect(0,0,size,size);ctx.lineJoin='round';ctx.strokeStyle='#172235';ctx.lineWidth=scale*0.075;
  if(hits)hits.length=0;
  for(const {points,color,p,normal} of polygons.sort((a,b)=>a.z-b.z)){
    if(hits)hits.push({p,normal,points:points.map(([x,y])=>[size/2+x*scale,size/2-y*scale])});
    ctx.beginPath();
    points.forEach(([x,y],i)=>ctx[i?'lineTo':'moveTo'](size/2+x*scale,size/2-y*scale));
    ctx.closePath();ctx.fillStyle=color;ctx.fill();ctx.stroke();
  }
}
const canPlay=c=>/^[2-6]x[2-6]$/.test(c.parent.p)&&!!mainAlg(c);
const playButton=c=>btn('player',icon('box',18)+'3D 재생 · 미러','secondary launch-player','',c.id);
function fingerTip(move){
  switch(move?.label){
    case 'U':return '오른손 검지로 뒷면 위쪽을 왼쪽으로 밀어 보세요.';
    case "U'":return '왼손 검지로 뒷면 위쪽을 오른쪽으로 밀어 보세요.';
    case 'U2':return '검지와 중지로 윗면을 두 번 연달아 밀어 보세요.';
    case 'R':case "R'":return '왼손으로 두 층을 고정하고 오른 손목으로 돌려 보세요.';
    case 'L':case "L'":return '오른손으로 두 층을 고정하고 왼 손목으로 돌려 보세요.';
    case 'F':return '오른손 검지로 앞면 위쪽을 오른쪽으로 밀어 보세요.';
    case "F'":return '왼손 검지로 앞면 위쪽을 왼쪽으로 밀어 보세요.';
    default:return move?'다음 동작까지 생각하며 편한 손 위치를 찾아보세요.':'마지막 동작까지 마쳤어요.';
  }
}
let playerFromDetail=false;
function openPlayer(c){
  playerFromDetail=panel==='detail';panel='player';
  const n=Number(c.parent.p[0]),turn=playerFromDetail?0:drill.turn,prefix=unturn(turn)+' ';
  const source=prefix+mainAlg(c);
  const setup=c.s&&!c.pic.startsWith('cases/')?c.s+' '+auf[turn]:'';
  const focusMode=({F2L:'F2L',AdvancedF2L:'F2L',OLL:'OLL'})[c.parent.id];
  let focusColors=!!focusMode;
  let mirrored=useLeft(c),moves,faces,at=0,yaw=-0.58,pitch=0.53,drag,auto=false,frame,progress=0;
  sheet(txt(c.name)+' · 3D 재생',`<div class="viewer">
    <div class="row"><button id="mirror" class="secondary" aria-pressed="${mirrored}">미러</button>
    <button class="textlink" id="recenter">시점 초기화</button><select id="tempo" aria-label="속도"><option value=".5">0.5배</option><option value="1" selected>1배</option><option value="2">2배</option></select></div>
    <canvas width="640" height="640" aria-label="드래그로 큐브를 돌려 볼 수 있어요"></canvas>
    <div class="row playback"><button id="rewind" aria-label="처음으로">${icon('redo')}</button><button id="prev" aria-label="이전 동작">${icon('back')}</button><button id="auto" class="primary">재생</button><button id="next" aria-label="다음 동작">${icon('right')}</button><b id="at"></b></div>
    ${focusMode?'<button class="textlink" id="playerColors" aria-pressed="true">전체 색상 보기</button>':''}
    <div class="algorithm" id="sequence"></div>
    <p id="tip"></p><p id="origin"></p><p>큐브를 드래그하면 시점이 바뀌어요. 미러는 좌우 반전한 케이스의 풀이예요.</p></div>`);
  const canvas=$('.viewer canvas');
  const draw=()=>paintCube(canvas,n,faces,yaw,pitch,moves[at],progress);
  function refresh(){
    $('#at').textContent=at+' / '+moves.length;
    $('#tip').textContent=fingerTip(moves[at]);
    $('#sequence').innerHTML=moves.map((m,i)=>i===at?'<mark>'+m.label+'</mark>':m.label).join(' ');
    $('#auto').textContent=auto?'일시 정지':at===moves.length?'다시 재생':'재생';
    $('#prev').disabled=at===0;$('#next').disabled=at===moves.length;
    draw();
  }
  function pause(){
    auto=false;cancelAnimationFrame(frame);frame=null;
  }
  function start(){
    pause();at=0;progress=0;
    moves=readMoves(source,n,mirrored);
    if(!moves){$('.viewer').innerHTML='<p>이 표기는 3D로 재생할 수 없어요. 회전 기호를 확인해 주세요.</p>';return}
    const initial=readMoves(setup,n,mirrored);
    if(initial){
      faces=cubeFaces(n);
      for(const move of initial)applyMove(faces,move);
      $('#origin').textContent='세팅 공식에서 시작해요. 선택한 풀이에 따라 마지막 윗면 정렬이 남을 수 있어요.';
    }else{
      faces=setupFaces(n,moves);
      $('#origin').textContent='대표 공식을 거꾸로 적용해 시작 모양을 만들어요.';
    }
    if(focusMode)playerColors(faces,focusColors?focusMode:'');
    refresh();
  }
  function animate(){
    auto=true;refresh();
    let last=performance.now();
    const run=now=>{
      if(!canvas.isConnected||!auto)return;
      const m=moves[at];
      progress+=Math.min(100,now-last)*Number($('#tempo').value)/(Math.abs(m.quarter)===2?780:540);
      last=now;
      if(progress>=1){
        applyMove(faces,m);at++;progress=0;
        if(at===moves.length)auto=false;
        refresh();
      }else draw();
      if(auto)frame=requestAnimationFrame(run);
    };
    frame=requestAnimationFrame(run);
  }
  $('#mirror').onclick=e=>{mirrored=!mirrored;e.currentTarget.setAttribute('aria-pressed',mirrored);start()};
  if(focusMode)$('#playerColors').onclick=e=>{
    focusColors=!focusColors;
    e.currentTarget.setAttribute('aria-pressed',focusColors);
    e.currentTarget.textContent=focusColors?'전체 색상 보기':focusMode+' 색상으로 돌아가기';
    playerColors(faces,focusColors?focusMode:'');draw();
  };
  $('#rewind').onclick=start;
  $('#auto').onclick=()=>{if(auto){pause();refresh()}else{if(at===moves.length)start();animate()}};
  $('#prev').onclick=()=>{pause();progress=0;applyMove(faces,moves[--at],-1);refresh()};
  $('#next').onclick=()=>{pause();progress=0;applyMove(faces,moves[at++]);refresh()};
  $('#recenter').onclick=()=>{yaw=-0.58;pitch=0.53;draw()};
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,yaw,pitch]};
  canvas.onpointermove=e=>{
    if(!drag)return;
    yaw=drag[2]+(e.clientX-drag[0])/85;pitch=drag[3]+(e.clientY-drag[1])/85;draw();
  };
  canvas.onlostpointercapture=()=>{drag=null};
  start();
}
