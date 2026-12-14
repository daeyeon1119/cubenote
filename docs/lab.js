'use strict';
let lab=null;
const labButton=c=>canPlay(c)?btn('tryCube',icon('box',16)+'직접 풀기','secondary try-cube','',c.id):'';
const phaseNames=['F2L','OLL','PLL','완성'];
const cubeSolved=faces=>{
  const colors=new Map();
  for(const f of faces){
    const n=f.normal.join();
    if(colors.has(n)&&colors.get(n)!==f.color)return false;
    colors.set(n,f.color);
  }
  return colors.size===6;
};
function centermap(faces){
  return new Map(faces.filter(f=>f.p.every((v,k)=>v===f.normal[k])).map(f=>[f.normal.join(),f.color]));
}
// Find the yellow center after a regrip. Evaluate every layer relative to it.
function cfopLevel(faces){
  if(cubeSolved(faces))return 3;
  const centers=centermap(faces);
  const up=faces.find(f=>f.color==='#ffdd36'&&f.p.every((v,k)=>v===f.normal[k])).normal;
  const axis=up.findIndex(v=>v!==0);
  if(faces.some(f=>f.p[axis]!==up[axis]&&centers.get(f.normal.join())!==f.color))return 0;
  return faces.every(f=>f.normal[axis]!==up[axis]||f.color==='#ffdd36')?2:1;
}
function playOn(faces,moves){
  for(const m of moves)applyMove(faces,m);
  return faces;
}
function inverseMoves(moves){
  return moves.slice().reverse().map(m=>({...m,quarter:-m.quarter,
    label:m.label.endsWith('2')?m.label:m.label.endsWith("'")?m.label.slice(0,-1):m.label+"'"}));
}
function cfopStart(faces){
  const center=centermap(faces);
  if(center.get('0,1,0')!=='#ffdd36'||center.get('0,0,1')!=='#15c586')return false;
  const wrong=faces.filter(f=>f.p[1]!==1&&center.get(f.normal.join())!==f.color);
  return wrong.length&&wrong.every(f=>f.p[0]!==0&&f.p[2]!==0)&&new Set(wrong.map(f=>[f.p[0],f.p[2]].join())).size===1;
}
function linkedPuzzle(mirror=false){
  // Construct one legal scramble backwards. Verify each boundary, including the cross.
  for(let tries=0;tries<40;tries++){
    const stages=phaseNames.slice(0,3).map(id=>{
      const list=bySet.get(id).cases,c=list[Math.floor(Math.random()*list.length)];
      return {name:c.name,moves:readMoves(c.a[0][0],3,mirror)};
    });
    if(stages.some(s=>!s.moves))continue;
    const route=stages.flatMap(s=>s.moves);
    const test=setupFaces(3,route);
    if(!cfopStart(test))continue;
    if(!stages.every((s,i)=>cfopLevel(playOn(test,s.moves))===i+1))continue;
    return {n:3,route,stages,goal:3,initial:setupFaces(3,route),scramble:inverseMoves(route)};
  }
  return null;
}
function labPuzzle(c,turn=0){
  const n=Number(c.parent.p[0]),mirror=leftMode(c);
  const route=readMoves(unturn(turn)+' '+mainAlg(c),n,mirror);
  if(!route)return null;
  const goal=({F2L:1,OLL:2,PLL:3})[c.parent.id]||3;
  const solved=faces=>goal===3?cubeSolved(faces):cfopLevel(faces)>=goal;
  let initial=setupFaces(n,route),scramble=inverseMoves(route);
  if(c.s&&n===3){
    const moves=readMoves(c.s+' '+auf[turn],n,mirror);
    if(moves){
      const test=playOn(cubeFaces(3),moves);
      if(!solved(test)&&solved(playOn(cubeFaces(3),moves.concat(route)))){
        initial=test;scramble=moves;
      }
    }
  }
  return {n,route,goal,initial,scramble};
}
function startCFOP(){
  const puzzle=linkedPuzzle(state.options.left);
  if(!puzzle)return toast('연계 문제를 만들지 못했어요. 다시 눌러 주세요.');
  if(lab)leaveLab();
  showLab(puzzle,null,false);
}
function openLab(c){
  const fromDetail=panel==='detail',turn=fromDetail?0:drill.turn;
  const puzzle=labPuzzle(c,turn);
  if(!puzzle)return toast('대표 공식의 회전 기호를 확인해 주세요.');
  showLab(puzzle,c,fromDetail);
}
function leaveLab(){
  if(!lab)return false;
  const l=lab;lab=null;
  clearInterval(l.clock);cancelAnimationFrame(l.frame);
  if(l.fromDetail){detailView();return true}
  return false;
}
function cloneFaces(list){return list.map(f=>({...f,p:f.p.slice(),normal:f.normal.slice()}))}
function labTime(l){return l.started==null?0:Math.max(0,Math.round((l.ended||performance.now())-l.started))}
function labGoal(l){
  if(l.stages)return cfopLevel(l.faces);
  if(l.goal===3)return cubeSolved(l.faces)?3:0;
  return cfopLevel(l.faces);
}
function showLab(puzzle,c,fromDetail){
  panel='lab';tick();
  const l=lab={...puzzle,c,fromDetail,faces:cloneFaces(puzzle.initial),moves:[],hits:[],yaw:-.58,pitch:.53,
    started:null,ended:null,level:0,split:[],milestones:[],busy:false,camera:false,hand:state.options.left,pending:[]};
  const {n,stages}=l,practice=!!c&&!fromDetail;
  if(practice&&drill.lab?.length){
    const past=readMoves(drill.lab.join(' '),n);
    if(past){l.moves=past;playOn(l.faces,past)}
  }
  const target=l.goal===1?'아래 두 층 완성':l.goal===2?'아래 두 층과 윗면 방향 완성':'여섯 면 완성';
  const title=stages?'CFOP 연계':(practice?'직접 풀기':txt(c.name));
  sheet(title,`<div class="workbench">
    <div class="row lab-status"><b>${stages?'마지막 F2L 페어부터':target}</b><span id="labTime">0.00초</span></div>
    ${stages?'<div id="phases"></div>':''}
    <canvas id="touchCube" width="620" height="620" aria-label="드래그로 층을 돌리는 큐브"></canvas>
    <p id="labMessage" role="status">스티커를 밀면 층이, 빈 곳을 밀면 시점이 돌아가요.</p>
    <div id="labMoves"></div>
    <div id="labControls">
      <div class="row lab-tools"><button id="viewTurn" class="secondary" aria-pressed="false">시점 회전</button><button id="centerView" class="textlink">정면</button>
      <button id="undoMove" class="textlink">한 수 취소</button><button id="resetLab" class="textlink">처음부터</button></div>
      <div id="turnKeys"></div>
      <div class="row"><button class="secondary big" id="moreTurns">기타 회전</button><button class="primary" id="judge">채점하기</button></div>
      <div id="labExtra" hidden><div id="extraKeys"></div><div class="row"><input id="moveInput" placeholder="회전 기호 입력" aria-label="회전 기호 입력" autocapitalize="off" spellcheck="false"><button id="runInput" class="secondary">적용</button></div></div>
    </div><div id="labResult"></div>
    ${stages?`<details><summary>실물 큐브 세팅</summary><div class="algorithm">${txt(moveText(l.scramble))}</div></details>
      <details><summary>처음 상태의 예시 풀이</summary><p>다른 풀이로 진행하면 이후 케이스가 달라질 수 있어요.</p>${stages.map((step,i)=>`<b>${phaseNames[i]} · ${txt(step.name)}</b><div class="algorithm">${txt(moveText(step.moves))}</div>`).join('')}</details>`:
    `<p>${useLeft(c)?'왼손 미러 · ':''}대표 공식으로 풀 수 있는 상태에서 시작해요. 같은 목표에 도달한 다른 풀이도 정답이에요.</p>`}
    </div>`);
  l.canvas=$('#touchCube');
  l.paint=(move=null,t=0)=>paintCube(l.canvas,n,l.faces,l.yaw,l.pitch,move,t,l.hits);
  l.clock=setInterval(()=>{if(l===lab&&l.started!=null&&!l.ended)$('#labTime').textContent=seconds(labTime(l))},100);
  const rows=letters=>['',"'",'2'].map(s=>letters.map(f=>`<button data-turn="${f+s}">${f+s}</button>`).join('')).join('');
  $('#turnKeys').innerHTML=rows(['U','R','F','L','D','B']);
  $('#extraKeys').innerHTML=rows(n>2?['M','E','S','x','y','z']:['x','y','z'])+(n>2?rows(['u','r','f','l','d','b']):'');
  $('#labControls').onclick=e=>{
    const word=e.target.closest('[data-turn]')?.dataset.turn;
    if(word)queueMoves(l,readMoves(word,n));
  };
  $('#moreTurns').onclick=()=>{$('#labExtra').hidden=!$('#labExtra').hidden;if(!$('#labExtra').hidden)$('#labExtra').scrollIntoView({block:'nearest'})};
  $('#runInput').onclick=()=>{
    const moves=readMoves($('#moveInput').value,n);
    if(!moves)return toast('회전 기호를 확인해 주세요.');
    $('#moveInput').value='';queueMoves(l,moves);
  };
  $('#centerView').onclick=()=>{if(!l.busy){l.yaw=-.58;l.pitch=.53;l.paint()}};
  $('#viewTurn').onclick=e=>{l.camera=!l.camera;e.target.setAttribute('aria-pressed',l.camera)};
  $('#undoMove').onclick=()=>{
    if(l.busy||!l.moves.length||l.ended)return;
    const m=l.moves.pop();applyMove(l.faces,m,-1);
    while(l.milestones.at(-1)>l.moves.length){l.milestones.pop();l.split.pop();l.level--}
    labRefresh(l);
  };
  $('#resetLab').onclick=()=>{
    if(l.busy||l.ended)return;
    l.moves=[];l.faces=cloneFaces(l.initial);l.started=null;l.level=0;l.split=[];l.milestones=[];
    $('#labTime').textContent='0.00초';$('#labMessage').textContent='처음 상태로 돌아왔어요.';labRefresh(l);
  };
  $('#judge').onclick=()=>{
    if(l.busy||l.ended)return;
    if(labGoal(l)>=l.goal&&l.moves.length)return labRefresh(l);
    $('#labMessage').textContent='아직 목표에 도달하지 않았어요. 계속 돌리거나 한 수를 취소하세요.';
    if(practice)$('#labResult').innerHTML='<button class="textlink" id="giveUp">풀이 확인 후 오답 기록</button>';
    if($('#giveUp'))$('#giveUp').onclick=()=>{
      if(l.busy||l.ended)return;
      closeSheet();drill.lab=null;drill.reason='turn';reveal();
      toast('오답 원인을 확인하고 채점해 주세요.');
    };
  };
  connectDrag(l);labRefresh(l,false);
}
function queueMoves(l,moves){
  if(!moves||!moves.length||l!==lab||l.ended)return;
  if(l.moves.length+l.pending.length+moves.length>500)return toast('500수까지 기록할 수 있어요. 처음부터 다시 시도하세요.');
  if(l.busy){if(moves.length===1&&l.pending.length<20)l.pending.push(moves[0]);return}
  if(l.started==null)l.started=performance.now();
  l.busy=true;
  const step=index=>{
    const m=moves[index],start=performance.now();
    const animate=now=>{
      if(l!==lab)return;
      const t=Math.min(1,(now-start)/(moves.length>1?50:145));
      if(t<1){l.paint(m,t*t*(3-2*t));l.frame=requestAnimationFrame(animate);return}
      applyMove(l.faces,m);l.moves.push(m);
      if(index+1<moves.length){
        l.paint();if(l.stages)phaseUpdate(l);step(index+1);
      }else{
        l.busy=false;labRefresh(l);
        if(!l.ended&&l.pending.length)queueMoves(l,[l.pending.shift()]);
      }
    };
    l.frame=requestAnimationFrame(animate);
  };
  step(0);
}
function phaseUpdate(l){
  // Later algorithms temporarily disturb already-finished layers.
  const next=Math.max(l.level,labGoal(l));
  if(l.started!=null){
    for(let i=l.level;i<next;i++){l.split[i]=labTime(l);l.milestones[i]=l.moves.length}
  }
  l.level=next;
  $('#phases').innerHTML=phaseNames.slice(0,3).map((name,i)=>`<span class="${i<next?'passed':i===next?'active':''}">${name} ${i<next?seconds(Math.max(0,l.split[i]-(l.split[i-1]||0))):''}</span>`).join('');
}
function labRefresh(l,grade=true){
  l.paint();
  $('#labMoves').textContent=l.moves.length+'수　'+moveText(l.moves.slice(-9));
  $('#undoMove').disabled=!l.moves.length;
  if(l.stages)phaseUpdate(l);
  const practice=l.c&&!l.fromDetail;
  if(practice&&grade){drill.lab=l.moves.map(m=>m.label);rememberSession()}
  if(!grade||!l.moves.length||labGoal(l)<l.goal||l.ended)return;
  l.ended=performance.now();const elapsed=labTime(l);
  $('#labTime').textContent=seconds(elapsed);$('#labControls').hidden=true;
  $('#labMessage').textContent='정답이에요! 목표 상태를 완성했어요.';
  if(l.stages){
    state.cfopCount++;state.cfop.push([today(),elapsed,l.split[0]||0,l.split[1]||0]);
    if(state.cfop.length>40)state.cfop.shift();
    save();
  }else if(practice){
    stopRecognition();drill.shown=true;advanceQuestion(true);
  }else{
    markProgress(l.c,true,true,{hint:0,solve:null,ms:null});save();render();
  }
  $('#labResult').innerHTML=l.stages?btn('cfop','새 연계 문제','primary'):btn('close',practice?'연습 계속하기':'돌아가기','primary');
}

// Hit testing uses the same projected sticker polygons as the renderer.
function hitSticker(hits,x,y){
  for(let k=hits.length-1;k>=0;k--){
    const h=hits[k];
    const cross=h.points.map(([u,v],i)=>{
      const [a,b]=h.points[(i+1)%4];return (x-u)*(b-v)-(y-v)*(a-u);
    });
    if(cross.every(v=>v>=0)||cross.every(v=>v<=0))return h;
  }
}
function swipeTurn(l,hit,dx,dy){
  const length=Math.hypot(dx,dy);
  if(length<10)return null;
  const {normal,p}=hit;
  let best=0,result=null;
  for(let axis=0;axis<3;axis++){
    if(normal[axis])continue;
    const v=rotatePoint(rotatePoint(rotatePoint(normal,axis,Math.PI/2),1,l.yaw),0,l.pitch);
    const magnitude=Math.hypot(v[0],v[1]);
    if(magnitude<.12)continue;
    const score=(dx*v[0]-dy*v[1])/magnitude/length;
    if(Math.abs(score)<=best)continue;
    const side=p[axis]>=0?1:-1,depth=(l.n-1)/2-Math.abs(p[axis])+1;
    let name=(depth>1?depth:'')+(side>0?'RUF':'LDB')[axis];
    if(l.n===3&&depth===2)name='MES'[axis];
    const move=readMoves(name,l.n)[0];
    result=readMoves(name+(move.quarter*score<0?"'":''),l.n)[0];best=Math.abs(score);
  }
  return best>.6?result:null;
}
function connectDrag(l){
  const canvas=l.canvas;
  let drag=null;
  canvas.onpointerdown=e=>{
    if(l.busy||drag)return;
    const r=canvas.getBoundingClientRect();
    const x=(e.clientX-r.left)*canvas.width/r.width,y=(e.clientY-r.top)*canvas.height/r.height;
    canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,yaw:l.yaw,pitch:l.pitch,id:e.pointerId,hit:!l.camera&&!l.ended&&hitSticker(l.hits,x,y)};
  };
  canvas.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId||drag.hit||l.busy)return;
    l.yaw=drag.yaw+(e.clientX-drag.x)/72;l.pitch=drag.pitch+(e.clientY-drag.y)/72;l.paint();
  };
  canvas.onpointerup=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    if(drag.hit){
      const m=swipeTurn(l,drag.hit,e.clientX-drag.x,e.clientY-drag.y);
      if(m)queueMoves(l,[m]);
    }
    drag=null;
  };
  canvas.onlostpointercapture=()=>{drag=null};
}
