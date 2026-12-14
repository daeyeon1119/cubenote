'use strict';
const SolveUI=(()=>{
  const C=SolveCore,V=SolveVision;
  const labels={w:'흰색',y:'노란색',b:'파란색',g:'초록색',r:'빨간색',o:'주황색'};
  const faceNames=['윗면','앞면','오른쪽'];
  const colorKey='cubenote-camera-colors';
  let profile={};
  try{profile=V.validProfile(JSON.parse(localStorage.getItem(colorKey)))}catch{}
  let x,video,worker,busy=false,scanId=0,solverId=0,anim=0,job=null;
  const q=id=>document.getElementById('sa-'+id);
  const el=(id,html)=>{if(q(id))q(id).innerHTML=html};
  const button=(op,html,cls='secondary',extra='')=>`<button type="button" class="${cls}" data-sa="${op}" ${extra}>${html}</button>`;
  const seq=events=>events.map(e=>e.m);
  const sec=n=>Number(n).toFixed(2)+'초';
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const defaults=()=>({scr:C.scramble().join(' '),bottom:'w',front:'g',auto:true,cross:'',events:[],splits:[],from:0,to:0,seconds:0,step:0,active:[0,1,2],points:null,anchors:[],track:true,mirror:false,replay:0,confirmed:false});
  const serialize=()=>({scr:x.scr,bottom:x.bottom,front:x.front,auto:x.auto,cross:x.cross,from:x.from,to:x.to,seconds:x.seconds,splits:x.splits.slice(),
    events:x.events.map(({m,t,q,gap})=>[m,t,!!q,!!gap])});
  function decode(v){
    if(!v||typeof v.scr!=='string'||!Object.hasOwn(labels,v.bottom)||!Object.hasOwn(labels,v.front)||!Array.isArray(v.events)||v.events.length>500)return null;
    try{
      const scramble=C.norm(v.scr);
      if(!scramble.length)return null;
      C.fromScramble(scramble,v.bottom,v.front);
      const n=t=>Number.isFinite(t)&&t>=0&&t<=86400?t:0;
      const events=v.events.map(row=>{
        const word=C.norm(String(row[0]));
        if(word.length!==1)throw Error();
        return {m:word[0],t:n(row[1]),q:row[2]===true,gap:row[3]===true};
      });
      const from=n(v.from),to=n(v.to),splits=Array.isArray(v.splits)?v.splits.slice(0,7):[];
      if(splits.some((t,i)=>!Number.isFinite(t)||t<(i?splits[i-1]:from)||t>to))splits.length=0;
      const legacy=v.auto===undefined&&(events.length>0||splits.length>0);
      const auto=!legacy&&v.auto!==false;
      const cross=legacy?v.bottom:typeof v.cross==='string'&&Object.hasOwn(labels,v.cross)?v.cross:'';
      return {scr:scramble.join(' '),bottom:v.bottom,front:v.front,auto,cross,events,from,to,seconds:n(v.seconds),splits};
    }catch{return null}
  }
  function restore(v,data){
    v.solves=[];
    for(const row of Array.isArray(data.solves)?data.solves.slice(0,30):[]){
      const valid=decode(row);
      if(!valid||(!valid.events.length&&valid.splits.length!==7))continue;
      const start=C.fromScramble(C.norm(valid.scr),valid.bottom,valid.front);
      if(valid.events.length&&!C.trace(start,seq(valid.events)).complete)continue;
      v.solves.push({...valid,events:valid.events.map(e=>[e.m,e.t,e.q,!!e.gap]),
        stamp:validCount(row.stamp),loss:(Array.isArray(row.loss)?row.loss:[]).slice(0,7).map(validCount),
        ids:(Array.isArray(row.ids)?row.ids:[]).filter(id=>['OLL','PLL'].includes(byId.get(id)?.parent.id)).slice(0,2)});
    }
  }
  function ready(){
    if(x)return;
    x=defaults();
    try{const saved=decode(JSON.parse(localStorage.getItem('cubenote-analysis')));if(saved)Object.assign(x,saved)}catch{}
  }
  function keep(){
    try{localStorage.setItem('cubenote-analysis',JSON.stringify(serialize()))}catch{}
  }
  function leave(){
    SolveCapture.close();
    stopReplay();
    if(busy)cancelScan();
    video?.pause();
    if(x)keep();
  }
  function forget(){
    if(x){leave();clearReport()}
    if(video)closeVideo();
    x=defaults();keep();
  }
  function options(which){
    return Object.entries(labels).filter(([k])=>which!=='front'||(k!==x.bottom&&k!==C.opposite[x.bottom])).map(([k,v])=>`<option value="${k}" ${x[which]===k?'selected':''}>${v}</option>`).join('');
  }
  const poseLabel=p=>'아래 '+labels[p.bottom]+' · 앞 '+labels[p.front];
  const poseList=()=>x.poses??=C.poses(C.norm(x.scr));
  const cameraPose=()=>poseList().find(p=>p.bottom===x.bottom&&p.front===x.front);
  const crossOptions=()=>'<option value="">자동</option>'+options('cross');
  function showBasis(){
    q('auto').checked=x.auto;q('bottom').value=x.bottom;q('front').innerHTML=options('front');
    q('cross').value=x.cross;
    q('basisTitle').textContent=(x.auto?'시작 자세 자동':'시작 자세 직접 설정')+' · Cross '+(labels[x.cross]||'자동');
    q('basisNote').textContent=x.auto&&!x.events.length?'첫 회전 직전 영상이나 입력한 풀이로 시작 자세를 찾습니다. 색을 바꾸면 직접 설정으로 전환돼요.':poseLabel(x)+(x.auto?' · 자동 추정':' · 직접 설정');
    const pose=x.auto&&!x.events.length?poseList().find(o=>o.bottom==='y'&&o.front==='g'):cameraPose();
    renderCube(q('thumb'),pose.state,null,0,pose.palette);
  }
  function section(){
    ready();
    return `<div class="solve-page" id="sa-root">
      <div class="row sa-heading"><h1>솔빙 분석</h1>${button('history',icon('book',16)+'내 기록 '+state.solves.length,'textlink')}</div>
      <section class="sa-card sa-start">
        <div class="row"><h2>3×3 스크램블</h2>${button('new',icon('redo',16)+'새 문제','textlink')}</div>
        <div class="sa-scramble"><canvas id="sa-thumb" width="300" height="300" aria-label="세팅 후 시작 모양"></canvas><div><div id="sa-scr" class="algorithm">${txt(x.scr)}</div>
        ${button('editScr','수정','textlink')}${button('copy',icon('copy',15)+'복사','textlink')}</div></div>
        <p>흰색 위 · 초록색 앞 기준으로 섞으세요. 미리보기 후에는 원하는 방향으로 바로 풀면 돼요.</p>
        <details class="sa-adjust" id="sa-basis"><summary id="sa-basisTitle">시작 자세 자동 · Cross 자동</summary>
          <p id="sa-basisNote"></p>
          <label><input type="checkbox" id="sa-auto">시작 자세 자동 감지</label>
          <div class="sa-pair"><label>시작 아랫면<select id="sa-bottom">${options('bottom')}</select></label><label>시작 앞면<select id="sa-front">${options('front')}</select></label></div>
          <label class="sa-duration">비교할 Cross 색<select id="sa-cross">${crossOptions()}</select></label>
          <p>Cross는 풀이 중 어떤 색의 십자가가 유지되는지 보고 추정해요. 풀이 기록이 없을 때는 시작 아랫면을 기준으로 추천해요.</p>
        </details>
        <div class="sa-actions">${button('reference','Cross 최단해 · CFOP 추천 풀이 보기','secondary')}</div>
      </section>
      <section class="sa-card">
        <div class="row"><h2>풀이 영상</h2><small class="sa-badge">기기 내 분석 · 베타</small></div>
        <p>미리보기 전에 촬영을 켜세요. 윗면·앞면·오른쪽 면이 잘 보이게 찍고, 다 푼 뒤 첫 회전 직전을 시작으로 지정하세요.</p>
        <div class="sa-pair">${button('capture',icon('camera',18)+(SolveCapture.available()?'앱에서 촬영':'촬영'),'primary')}${button('file',icon('load',17)+'영상 불러오기','secondary big')}</div>
        <input type="file" accept="video/*" id="sa-camera" capture="environment" hidden>
        <input type="file" accept="video/*" id="sa-file" hidden>
        <div class="row"><small>기기에서만 분석 · 영상 저장 안 함</small>${SolveCapture.available()?button('native','기본 카메라','textlink'):''}</div>
        <div id="sa-loadState" role="status"></div>
        <div id="sa-media" hidden>
          <div class="row"><small id="sa-info"></small>${button('remove','영상 닫기','textlink')}</div>
          <div class="sa-stage"><div id="sa-player"></div><canvas id="sa-grid" aria-label="실제 색 판독 결과와 위치 조정"></canvas></div>
          <div class="sa-tools">${button('counterclock','↶ 90°','secondary','aria-label="왼쪽 90도 회전"')}${button('clockwise','↷ 90°','secondary','aria-label="오른쪽 90도 회전"')}${button('locate','영역 찾기','secondary')}${button('calibrate','색상 보정','secondary')}</div>
          <div class="row sa-controls">${button('backFrame','−','secondary','aria-label="이전 프레임"')}${button('play','재생','secondary','id="sa-play"')}${button('nextFrame','+','secondary','aria-label="다음 프레임"')}<b id="sa-now">0.00초</b><select id="sa-rate" aria-label="재생 속도"><option value=".25">¼배</option><option value=".5">½배</option><option value="1" selected>1배</option></select></div>
          <input id="sa-scrub" type="range" min="0" step=".001" value="0" aria-label="영상 위치">
          <p class="sa-tiny">첫 회전 직전까지 이동해 시작을 누르세요. 마지막 회전 직후에 끝을 누르세요.</p>
          <div class="sa-pair">${button('from','','secondary','id="sa-from"')}${button('to','','secondary','id="sa-to"')}</div>
          <p id="sa-signal" role="status"></p>
          <div class="sa-pair sa-faces" id="sa-faces"></div>
          <p class="sa-tiny" id="sa-readingHint">?는 미판독입니다. 보이지 않는 면을 눌러 제외하세요.</p>
          <div id="sa-process">${button('scan','회전 분석','primary')}${button('continue','여기부터 다시','secondary')}</div>
          <div id="sa-scanState" role="status"></div>
          <details class="sa-adjust" id="sa-align"><summary>위치 조정 · 좌우 반전 · 촬영 속도</summary>
          <p>파란 점을 각 면의 모서리에 맞추세요. 보이지 않는 면은 끄세요.</p>
          <div class="sa-pair"><label><input type="checkbox" id="sa-track" ${x.track?'checked':''}>위치 자동 추적</label>
          <label><input type="checkbox" id="sa-mirror" ${x.mirror?'checked':''}>영상 좌우 반전</label></div>
          <div class="sa-pair">${button('anchor','현재 위치 저장')}${button('resetGrid','영역 초기화')}</div>
          <p>큐브가 많이 움직이면 다른 시점에도 위치를 저장하세요. 두 지점부터는 저장한 위치를 연결해요.</p>
          <label>영상 촬영 속도<select id="sa-speed">${[30,60,120].map(n=>`<option value="${n}" ${(x.fps||60)===n?'selected':''}>${n} fps</option>`).join('')}</select></label>
          </details>
          <details class="sa-adjust" id="sa-markers"><summary>영상 보면서 단계별 시간 찍기</summary>
            <div id="sa-splits"></div>
            <p>첫 회전 직전을 시작으로 지정하고, 각 단계를 끝낼 때 눌러 주세요. 건너뛴 단계는 같은 시각을 한 번 더 찍으세요. 시작이나 끝을 바꾸면 초기화돼요.</p>
          </details>
          ${button('add','이 시점에 회전 입력','secondary sa-wide')}
        </div>
      </section>
      <section class="sa-card" id="sa-log">
        <div class="row"><h2>회전 기록</h2>${button('manual',icon('book',15)+'기호 입력','textlink')}</div>
        <div id="sa-review"></div>
        <div class="sa-pair">${button('add','현재 시점에 추가','secondary')}${button('undo','수정 취소','secondary','id="sa-undo"')}</div>
        <div id="sa-validation"></div>
        <label class="sa-duration">풀이 시간 (초)<input id="sa-duration" type="number" min="0" max="86400" step=".01" inputmode="decimal" placeholder="선택" value="${x.seconds||''}"></label>
        ${button('analyze','CFOP 비교하기','primary','id="sa-compare"')}
      </section>
      <div id="sa-report"></div>
    </div>`;
  }
  function start(){
    const scr=C.norm(x.scr);
    if(!scr.length)throw Error('스크램블을 입력하세요.');
    return C.fromScramble(scr,x.bottom,x.front);
  }
  const palette=()=>C.scheme(x.bottom,x.front);
  function renderCube(canvas,s,m=null,amount=0,colors=palette()){
    if(canvas)paintCube(canvas,3,C.stickers(s,colors),-.61,.54,m,amount);
  }
  function mount(){
    if(!q('root'))return;
    stopReplay();if(busy)cancelScan();
    q('root').onclick=e=>{
      const b=e.target.closest('[data-sa]');if(b&&!b.disabled)act(b.dataset.sa,b.dataset.val);
    };
    q('auto').onchange=e=>{x.auto=e.target.checked;resetBasis()};
    q('cross').onchange=e=>{x.cross=e.target.value;keep();showBasis();clearReport()};
    q('bottom').onchange=e=>{
      x.auto=false;
      x.bottom=e.target.value;if([x.bottom,C.opposite[x.bottom]].includes(x.front))x.front=Object.keys(labels).find(c=>c!==x.bottom&&c!==C.opposite[x.bottom]);
      q('front').innerHTML=options('front');resetBasis();
    };
    q('front').onchange=e=>{x.auto=false;x.front=e.target.value;resetBasis()};
    for(const k of ['file','camera'])q(k).onchange=e=>{
      const file=e.target.files[0];if(file)attach(file);
    };
    q('duration').onchange=e=>{x.seconds=clamp(Number(e.target.value)||0,0,86400);e.target.value=x.seconds||'';keep();clearReport()};
    showBasis();refreshLog();
    if(video&&video.readyState>=1)bindVideo();
    if(x.report)renderReport();
  }
  function resetBasis(){
    if(busy)cancelScan();
    invalidate();if(video)drawGrid();
  }
  function clearReport(){
    solverId++;worker?.terminate();worker=null;stopReplay();x.report=null;el('report','');
  }
  function invalidate(){
    clearReport();x.confirmed=false;
    if(x.auto&&x.events.length&&!C.trace(start(),seq(x.events)).complete){
      const matches=C.solvedPoses(poseList(),seq(x.events));
      if(matches.length===1){x.bottom=matches[0].bottom;x.front=matches[0].front}
    }
    showBasis();refreshLog();keep();
  }
  function mediaMessage(message){
    el('loadState',message?`<p class="sa-check">${txt(message)}</p>`:'');
    if(message)q('loadState')?.scrollIntoView({block:'nearest'});
  }
  async function attach(file){
    if(busy)cancelScan();
    if(video)closeVideo();
    if(!file.size)return mediaMessage('카메라에서 빈 파일이 전달됐어요. 갤러리에서 영상을 선택하세요.');
    el('loadState','영상 여는 중…');
    const v=video=document.createElement('video');
    v.muted=true;v.defaultMuted=true;v.playsInline=true;v.preload='auto';
    v.setAttribute('playsinline','');v.setAttribute('muted','');
    q('player').replaceChildren(v);
    const timeout=setTimeout(()=>{
      if(video===v&&!v.readyState)mediaMessage('영상을 열지 못했어요. 갤러리에서 선택하거나 앱에서 촬영을 이용해 주세요.');
    },12000);
    v.onerror=()=>{
      clearTimeout(timeout);if(video!==v)return;
      const code=v.error?.code;
      mediaMessage(code===3||code===4?'이 영상을 해독할 수 없어요. 앱에서 촬영하거나 H.264 MP4로 저장한 영상을 선택하세요.':'영상 파일을 읽지 못했어요. 갤러리에서 직접 선택하거나 앱에서 촬영을 이용하세요.');
    };
    v.onloadedmetadata=()=>{
      if(video!==v||!q('media'))return;
      clearTimeout(timeout);
      if(v.duration===Infinity&&!v.dataset.checked){
        v.dataset.checked='1';
        v.addEventListener('seeked',()=>{v.currentTime=0;v.onloadedmetadata()},{once:true});
        v.currentTime=1e8;return;
      }
      if(!Number.isFinite(v.duration)||v.duration<=0){mediaMessage('영상 길이를 읽을 수 없어요. 앱에서 촬영하거나 다른 파일을 선택하세요.');return}
      openVideo(v);
    };
    // A native capture may return a temporary file handle. Buffer short clips
    // before the system file picker releases it. Keep large files streaming.
    let src=file;
    if(file.size<=48*1024*1024){
      try{src=new Blob([await file.arrayBuffer()],{type:file.type||'video/mp4'})}catch{}
    }
    if(video!==v)return;
    v.src=URL.createObjectURL(src);v.load();
  }
  async function useClip(clip){
    if(video)closeVideo();
    const v=video=SolveCapture.framePlayer(clip);
    v.onerror=()=>{if(video===v)mediaMessage('녹화한 장면을 읽지 못했어요. 기본 카메라로 촬영해 주세요.')};
    try{
      await v.seek(0);
      if(video===v&&q('media'))openVideo(v);
    }catch{v.onerror?.()}
  }
  function openVideo(v){
    x.from=0;x.to=v.duration;x.diagnostics=null;x.splits=[];x.seconds=0;x.points=null;x.anchors=[];x.mirror=false;
    x.active=[0,1,2];x.fps=v.clip?30:60;x.turn=0;
    q('duration').value='';q('mirror').checked=false;q('speed').value=x.fps;
    el('scanState','');mediaMessage(v.clip?.full?'녹화 한도에 도달해 지금까지의 장면을 불러왔어요.':'');
    bindVideo();invalidate();
    q('media').scrollIntoView({block:'start'});
  }
  function grab(){
    const w=video.videoWidth,h=video.videoHeight;
    if(!w||!h||video.readyState<2)return;
    const canvas=x.cv??=document.createElement('canvas');
    const scale=Math.min(1,520/Math.max(w,h));
    const dw=Math.round(scale*w),dh=Math.round(scale*h),side=x.turn%2;
    if(canvas.width!==(side?dh:dw)||canvas.height!==(side?dw:dh)){canvas.width=side?dh:dw;canvas.height=side?dw:dh}
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.setTransform(x.mirror?-1:1,0,0,1,canvas.width/2,canvas.height/2);
    ctx.rotate(x.turn*Math.PI/2);ctx.drawImage(video,-dw/2,-dh/2,dw,dh);
    return ctx.getImageData(0,0,canvas.width,canvas.height);
  }
  function orient(v,inside=false){
    const side=x.turn%2,ratio=video.videoWidth/video.videoHeight;
    let box=v.parentElement;
    if(inside){
      box=document.createElement('div');box.className='sa-clipbox';v.replaceWith(box);box.append(v);
      box.style.setProperty('--aspect',side?1/ratio:ratio);
    }
    const style=v.style;
    style.width=(side?ratio*100:100)+'%';style.height=(side?100/ratio:100)+'%';
    style.transform=`translate(-50%,-50%) scaleX(${x.mirror?-1:1}) rotate(${x.turn*90}deg)`;
    if(!inside){
      const overlay=q('grid');
      overlay.width=800;overlay.height=Math.round(800*(side?ratio:1/ratio));
      overlay.parentElement.style.setProperty('--aspect',side?1/ratio:ratio);
    }
  }
  function rotateVideo(dir){
    video.pause();
    const grid=q('grid'),r=V.turnGrid(x.points,x.active,dir,grid.width,grid.height);
    x.turn=(x.turn+dir+4)%4;
    orient(video);
    if(x.anchors.length){
      x.points=r.points;x.active=r.active;
      for(const a of x.anchors)a.points=r.order.map(j=>{
        const [u,v]=a.points[j];return dir===1?[1-v,u]:[v,1-u];
      });
    }else x.points=V.initial(grid.width,grid.height);
    clearReport();faceButtons();drawGrid();
  }
  function excludeCovered(frame,points){
    if(x.active.length<=1)return false;
    const check=V.visibleFaces(frame,points,x.active,profile);
    if(!check.ignored.length)return false;
    x.active=check.active;faceButtons();
    toast(check.ignored.map(i=>faceNames[i]).join(' · ')+' 판독 부족으로 제외했어요. 면을 누르면 다시 켜져요.');
    return true;
  }
  function locateFrame(){
    video.pause();
    const frame=grab();
    if(!frame)return mediaMessage('첫 회전 직전 화면으로 이동해 주세요.');
    const poses=poseList();
    if(x.anchors.length){
      excludeCovered(frame,x.points);drawGrid();
      q('readingHint').textContent+=' 저장한 위치를 유지했어요. 다시 찾으려면 영역을 초기화하세요.';return;
    }
    const fit=V.locate(frame,poses,profile);
    if(fit){
      x.active=[0,1,2];x.points=fit.points;anchor(true);faceButtons();drawGrid();
      return toast('스크램블과 일치하는 스티커 '+fit.hits+'개를 찾았어요.');
    }
    const candidate=V.suggest(frame,profile);
    if(candidate){
      x.points=candidate.points;x.active=candidate.active;anchor(true);faceButtons();drawGrid();
      q('readingHint').textContent=faceNames[candidate.primary]+'의 색 배열로 위치를 추정했어요. 파란 점과 켜진 면을 확인하세요.';
      return;
    }
    drawGrid();
    q('readingHint').textContent='자동으로 위치를 맞추기 어려워요. 파란 점을 실제 모서리에 끌어 놓고 안 보이는 면을 눌러 끄세요.';
  }
  function pointsAt(t){
    if(!x.anchors.length)return x.points;
    const j=x.anchors.findIndex(a=>a.t>=t);
    if(j===0)return x.anchors[0].points;
    if(j<0)return x.anchors.at(-1).points;
    const a=x.anchors[j-1],b=x.anchors[j],r=(t-a.t)/(b.t-a.t);
    return a.points.map((v,i)=>v.map((u,k)=>u+(b.points[i][k]-u)*r));
  }
  function anchor(silent=false){
    x.anchors=x.anchors.filter(a=>Math.abs(a.t-video.currentTime)>.02);
    x.anchors.push({t:video.currentTime,points:x.points.map(r=>r.slice())});x.anchors.sort((a,b)=>a.t-b.t);
    if(!silent)toast('영역 '+x.anchors.length+'곳을 연결했어요.');
  }
  function drawGrid(index=-1){
    if(!q('grid')||!x.points||!video||busy)return;
    const frame=grab(),grid=V.grid(x.points,x.active);
    const auto=x.auto&&Math.abs(x.from-video.currentTime)<.2;
    if(!frame)return V.overlay(q('grid'),x.points,x.active,[],null,index);
    const found=auto?V.identify(frame,grid,poseList(),profile):null;
    const expected=(found||cameraPose()).visible;
    const model=V.makeModel(profile,frame,grid),a=V.sample(frame,grid,model);
    V.overlay(q('grid'),x.points,x.active,[],a.sticker,index);
    readout(grid,a.sticker);
    const match=grid.filter(({slot})=>V.palette[a.sticker[slot]]===expected[slot]).length;
    const startFrame=Math.abs(x.from-video.currentTime)<.2;
    const detected='색상 감지 '+a.n+' / '+grid.length+'개';
    q('signal').textContent=(found?poseLabel(found)+' 자동 감지 · ':'')+detected+(auto&&!found?' · 시작 자세 미확인':startFrame?' · 시작 상태 일치 '+match+'개':'');
    if(new Set(a.sticker.filter(c=>c>=0)).size<3)q('readingHint').textContent='서로 다른 색이 충분히 보이지 않아요. 파란 점을 큐브 모서리에 맞추세요.';
    else if(auto&&!found&&a.n>=5)q('readingHint').textContent+=' 섞은 상태와 격자 방향을 확인하세요.';
  }
  function updateTime(){
    if(!video||!q('now'))return;
    q('now').textContent=sec(video.currentTime);q('scrub').value=video.currentTime;
    if(!busy){
      const i=x.events.filter(e=>e.t<=video.currentTime+.002).length;
      if(i!==x.step){x.step=i;previewStep()}
    }
  }
  function rangeLabels(){
    q('from').textContent='시작 '+sec(x.from);q('to').textContent='끝 '+sec(x.to);
    refreshSplits();
  }
  function splitTime(i){
    return x.splits[i]-(i?x.splits[i-1]:x.from);
  }
  function refreshSplits(){
    const n=x.splits.length;
    el('splits',`<div class="sa-pair">${n<7?button('split',C.stageNames[n]+' 완료','primary'):button('reference','구간별 비교','primary')}${button('unsplit','마지막 취소','secondary',n?'':'disabled')}</div>
      <div class="sa-chips">${x.splits.map((t,i)=>button('jumpSplit',C.stageNames[i]+' '+sec(splitTime(i)),'',`data-val="${i}"`)).join('')}</div>`);
  }
  function splitReport(ref){
    const total=x.splits[6]-x.from;
    return `<section class="sa-card"><h2>직접 찍은 구간 · ${sec(total)}</h2>
      <p>표시한 구간 시간과 추천 경로의 수를 보여줘요. 실제 풀이의 회전 수와 효율은 계산하지 않았어요.</p>
      ${ref.stages.map((s,i)=>`<div class="row sa-splitrow"><b>${s.name}</b><span>${sec(splitTime(i))} · 추천 ${s.moves}수</span></div>
      <progress aria-label="${s.name} 시간 비중" max="${total||1}" value="${splitTime(i)}"></progress>`).join('')}
      <div class="sa-actions">${button('saveTimes','구간 시간 저장','primary','id="sa-store"')}</div></section>`;
  }
  function faceButtons(){
    el('faces',faceNames.map((t,k)=>button('face',`<span>${t}<small id="sa-n${k}">${x.active.includes(k)?'':'꺼짐'}</small></span><span class="sa-stickers" id="sa-cells${k}">${'<i>?</i>'.repeat(9)}</span>`,'secondary',`data-val="${k}" aria-pressed="${x.active.includes(k)}"`)).join(''));
  }
  function readout(cells,sticker){
    const weak=[];
    for(const [index,face] of x.active.entries()){
      let n=0;
      const dots=q('cells'+face).children;
      for(let j=0;j<9;j++){
        const color=V.palette[sticker[cells[index*9+j].slot]],dot=dots[j];
        if(color)n++;
        if(dot.dataset.color===(color||'?'))continue;
        dot.dataset.color=color||'?';dot.style.backgroundColor=color?inks[color]:'';
        dot.textContent=color?'':'?';dot.title=color?labels[color]:'미판독';
      }
      q('n'+face).textContent=n+'/9';
      if(n<4)weak.push(faceNames[face]);
    }
    q('readingHint').textContent=weak.length?'판독 부족 · '+weak.join(', ')+'. 손에 가린 면은 눌러 끄세요.':'?는 미판독입니다. 보이지 않는 면은 눌러 끄세요.';
  }
  function bindVideo(){
    const v=video,overlay=q('grid');
    q('media').hidden=false;q('player').replaceChildren(v);orient(v);
    q('info').textContent=(v.clip?v.frames.length+'프레임':v.videoWidth+' × '+v.videoHeight)+' · '+sec(v.duration);
    q('align').open=!v.clip;q('speed').parentElement.hidden=!!v.clip;
    x.points??=V.initial(overlay.width,overlay.height);rangeLabels();faceButtons();
    q('scrub').max=v.duration;q('scrub').oninput=e=>{if(!busy){v.pause();v.currentTime=Number(e.target.value)}};
    q('rate').onchange=e=>{if(!busy)v.playbackRate=Number(e.target.value)};
    q('speed').onchange=e=>x.fps=Number(e.target.value);
    q('track').onchange=e=>x.track=e.target.checked;
    q('mirror').onchange=e=>{x.mirror=e.target.checked;orient(v);drawGrid()};
    v.onplay=()=>{if(q('play'))q('play').textContent='정지'};
    v.onpause=()=>{if(q('play'))q('play').textContent='재생';if(!busy)drawGrid()};
    let drawn=0;
    v.ontimeupdate=()=>{updateTime();if(!busy&&!v.paused&&performance.now()-drawn>120){drawn=performance.now();x.points=pointsAt(v.currentTime).map(p=>p.slice());drawGrid()}};
    v.onloadeddata=()=>drawGrid();
    v.onseeked=()=>{if(!busy&&q('grid')){x.points=pointsAt(v.currentTime).map(p=>p.slice());drawGrid();updateTime()}};
    let held=-1;
    const point=e=>{const r=overlay.getBoundingClientRect();return [clamp((e.clientX-r.left)/r.width,0,1),clamp((e.clientY-r.top)/r.height,0,1)]};
    overlay.onpointerdown=e=>{
      if(busy)return;
      v.pause();overlay.setPointerCapture(e.pointerId);
      const [u,w]=point(e);
      let min=.11;
      for(const i of new Set(x.active.flatMap(k=>V.quads[k]))){
        const p=x.points[i],dist=Math.hypot(p[0]-u,(p[1]-w)*overlay.height/overlay.width);
        if(dist<min){held=i;min=dist}
      }
      if(held>=0)drawGrid(held);
    };
    overlay.onpointermove=e=>{if(held>=0){x.points[held]=point(e);drawGrid(held)}};
    overlay.onlostpointercapture=()=>{if(held>=0){held=-1;anchor(true);drawGrid()}};
    drawGrid();updateTime();
  }

  function seek(v,t){
    if(v.clip)return v.seek(t);
    return new Promise((resolve,reject)=>{
      if(!v.seeking&&Math.abs(v.currentTime-t)<.001&&v.readyState>=2)return resolve();
      const timer=setTimeout(()=>{v.removeEventListener('seeked',onseek);reject(Error('영상 위치를 읽지 못했어요.'))},8000);
      const onseek=()=>{clearTimeout(timer);resolve()};
      v.addEventListener('seeked',onseek,{once:true});v.currentTime=t;
    });
  }
  function lockScan(value){
    busy=value;
    if(!q('media'))return;
    for(const node of q('root').querySelectorAll('input,button,select'))node.disabled=value;
    el('process',value?button('cancelScan','분석 중지','secondary'):button('scan','회전 분석','primary')+button('continue','여기부터 다시','secondary'));
    q('media').classList.toggle('scanning',value);
    if(!value)refreshLog();
  }
  function cancelScan(){
    scanId++;
    if(job){job();job=null}
    if(video){video.pause();video.playbackRate=Number(q('rate')?.value||1)}
    lockScan(false);el('scanState','분석을 중지했어요. 기존 기록을 유지합니다.');drawGrid();
  }
  async function scan(resume){
    if(!video||busy)return;
    const v=video,at=resume?Math.max(x.from,v.currentTime):x.from;
    if(at+.05>=x.to)return toast('분석할 시작·끝 위치를 다시 지정하세요.');
    stopReplay();const id=++scanId;
    v.pause();lockScan(true);el('scanState','시작 색상을 읽고 있어요.');
    try{
      const prefix=resume?x.events.filter(e=>e.t<=at):[];
      await seek(v,at);
      if(id!==scanId)return;
      const first=grab();if(!first)throw Error('영상을 읽지 못했어요.');
      if(!prefix.length&&x.anchors.length)excludeCovered(first,pointsAt(at));
      let initialGrid=V.grid(pointsAt(at),x.active);
      let pose=x.auto&&!prefix.length?V.identify(first,initialGrid,poseList(),profile):cameraPose();
      if(!pose&&x.active.length===3&&!x.anchors.length){
        const fit=V.locate(first,poseList(),profile);
        if(fit){x.points=fit.points;pose=fit.pose;initialGrid=V.grid(x.points,x.active)}
        else{
          const candidate=V.suggest(first,profile);
          if(candidate){
            x.points=candidate.points;x.active=candidate.active;anchor(true);faceButtons();
            initialGrid=V.grid(x.points,x.active);
            pose=V.identify(first,initialGrid,poseList(),profile);
          }
        }
      }
      if(!pose&&!prefix.length&&excludeCovered(first,pointsAt(at))){
        initialGrid=V.grid(pointsAt(at),x.active);
        pose=V.identify(first,initialGrid,poseList(),profile);
      }
      if(!pose){
        const {n}=V.sample(first,initialGrid,V.makeModel(profile,first,initialGrid));
        throw Error(n<5?'색을 읽을 수 있는 칸이 부족해요. 격자가 큐브에 맞는지 확인하고 잘못 읽은 색을 보정하세요.':
          '색은 '+n+'칸 읽었지만 스크램블과 시작 자세를 맞추지 못했어요. 반전·회전 방향과 첫 회전 직전을 확인하세요.');
      }
      const init=C.run(pose.state,seq(prefix)),color=pose.palette,expected=C.faces(init,color);
      const model=V.modelFor(first,initialGrid,expected,profile);
      const observed=V.sample(first,initialGrid,model);
      const matched=initialGrid.filter(({slot})=>V.palette[observed.sticker[slot]]===expected[slot]).length;
      if(matched<Math.max(4,observed.n*.6))throw Error('시작 상태가 잘 맞지 않아요. 첫 회전 직전의 화면, 스크램블, 아래·앞면 색과 파란 점 위치를 확인하세요.');
      const track=V.tracker(),beam=V.decoder(init,color,x.active,prefix,at);
      const duration=x.to-at;
      let last=-1,prevUI=-1,frames=0;
      const consume=t=>{
        if(t<at-.02||t> x.to+.04||t-last<.004)return;
        const frame=grab();if(!frame)return;
        const box=track(frame,pointsAt(t),x.active,model,x.track&&x.anchors.length<2);
        const cells=V.grid(box,x.active),sample=V.sample(frame,cells,model);
        beam.feed(sample.sticker,t);last=t;frames++;
        if(t-prevUI>.08){
          V.overlay(q('grid'),box,x.active,color,sample.sticker);
          readout(cells,sample.sticker);
          el('scanState',`<progress max="1" value="${clamp((t-at)/duration,0,1)}"></progress> ${frames}프레임 · 회전 후보 ${beam.output().events.length}개`);
          prevUI=t;
        }
      };
      consume(at);
      const readFrames=async()=>{
        const dt=1/Math.min(30,x.fps||30);
        const times=v.frames?v.frames.map(f=>f.t):null;
        let k=0,yieldAt=performance.now();
        while(id===scanId&&beam.output().events.length<500){
          const t=times?times[k++]:at+(++k)*dt;
          if(t===undefined||t>x.to+.0001)break;
          if(t<=last+.003)continue;
          await seek(v,t);
          if(id!==scanId)return;
          consume(t);
          if(performance.now()-yieldAt>60){
            await new Promise(resolve=>setTimeout(resolve,0));yieldAt=performance.now();
          }
        }
      };
      if(v.clip)await readFrames();
      else try{
        v.playbackRate=Math.min(1,30/(x.fps||60));
        await new Promise((resolve,reject)=>{
        let cb=0,timer=0,finished=false;
        const done=()=>{
          if(finished)return;finished=true;
          if(v.cancelVideoFrameCallback)v.cancelVideoFrameCallback(cb);else cancelAnimationFrame(cb);
          clearInterval(timer);v.removeEventListener('ended',done);v.pause();resolve();
        };
        job=done;
        const loop=(now,meta)=>{
          if(finished||id!==scanId)return done();
          const t=meta?.mediaTime??v.currentTime;
          try{consume(t)}catch(e){reject(e);done();return}
          if(t>=x.to-.002||v.ended||beam.output().events.length>=500)return done();
          cb=v.requestVideoFrameCallback?v.requestVideoFrameCallback(loop):requestAnimationFrame(loop);
        };
        v.addEventListener('ended',done);
        let checkpoint=v.currentTime;
        timer=setInterval(()=>{
          if(v.ended||v.currentTime>=x.to)return done();
          if(v.currentTime===checkpoint){reject(Error('영상 재생이 멈췄어요. 화면을 열어 두고 다시 시도하세요.'));done()}
          checkpoint=v.currentTime;
        },10000);
        v.play().then(()=>loop()).catch(e=>{reject(e);done()});
        });
        if(frames<2&&id===scanId)await readFrames();
      }catch(e){
        if(id!==scanId)return;
        if(v.error||v.readyState<1)throw Error('영상 해독이 중단됐어요. 앱에서 직접 촬영하거나 다른 영상을 선택하세요.');
        el('scanState','연속 재생이 어려워 장면을 하나씩 읽고 있어요.');
        await readFrames();
      }
      if(id!==scanId)return;
      const out=beam.output(),found=out.events.length-prefix.length;
      if(found<=0||out.accepted<2)throw Error('신뢰할 수 있는 회전을 찾지 못했어요. 시작 자세와 인식 영역을 확인하거나 직접 입력하세요.');
      snapshot();x.bottom=pose.bottom;x.front=pose.front;x.events=out.events;x.step=x.events.length;x.seconds=Number((x.to-x.from).toFixed(3));
      q('duration').value=x.seconds;
      x.diagnostics={samples:out.samples,poor:out.poor,missing:out.missing,weak:x.active.length===1||out.poor>out.samples*.35};
      if(x.diagnostics.weak)q('markers').open=true;
      invalidate();el('scanState',`${frames}프레임 검사 · ${out.poor}프레임 판독 보류 · ${found}개 회전 추정`);
      q('log').scrollIntoView({block:'start'});
    }catch(e){if(id===scanId){q('align').open=true;q('scanState').textContent=e.message||'영상을 분석하지 못했어요.';q('scanState').insertAdjacentHTML('beforeend',button('adjust','시작 자세 확인','textlink'));q('scanState').scrollIntoView({block:'nearest'})}}
    finally{if(id===scanId){job=null;v.pause();v.playbackRate=Number(q('rate').value);lockScan(false);drawGrid()}}
  }
  function snapshot(){
    x.previous={events:x.events.map(e=>({...e})),seconds:x.seconds,step:x.step,diagnostics:x.diagnostics,bottom:x.bottom,front:x.front,auto:x.auto};
  }
  function previewStep(){
    if(!q('mini'))return;
    const at=clamp(x.step,0,x.events.length);
    renderCube(q('mini'),C.run(start(),seq(x.events.slice(0,at))));
    q('step').value=at;
    q('stepTitle').textContent=at+' / '+x.events.length+(at?'　'+x.events[at-1].m:'　시작');
    const list=q('moves');
    const prev=list.querySelector('.current');if(prev)prev.classList.remove('current');
    const next=list.children[at-1];
    if(next){next.classList.add('current');list.scrollTop=Math.max(0,next.offsetTop-list.clientHeight/2)}
  }
  function refreshLog(){
    if(!q('log'))return;
    const n=x.events.length,uncertain=x.events.filter(e=>e.q).length,bridged=x.events.filter(e=>e.gap).length;
    el('review',n?`<div class="sa-mini"><canvas width="256" height="256" id="sa-mini"></canvas><div><strong id="sa-stepTitle"></strong><input type="range" id="sa-step" min="0" max="${n}" value="${x.step}" aria-label="회전 탐색">
      <p>기호를 누르면 영상과 대조하고 수정할 수 있어요.</p></div></div>
      ${bridged?`<p class="sa-coach">가림 전후의 색을 비교해 <b>${bridged}개 회전</b>을 역추적했어요. ↔ 표시의 순서와 시각은 추정값이에요. 영상을 보며 확인하세요.</p>`:''}
      <div class="sa-chips" id="sa-moves">${x.events.map((e,i)=>button('move',txt(e.m)+(e.gap?' ↔':e.q?' ?':''),e.q?'flagged':'',`data-val="${i}" aria-label="${i+1}번째 ${e.gap?'역추적 ':''}${txt(e.m)} 수정"`)).join('')}</div>
      ${uncertain?button('unsure','확인할 회전 '+uncertain+'개 · 다음 위치','textlink'):''}
      ${x.diagnostics?.missing.length?button('gaps','판독 보류 구간 확인','textlink'):''}`:'<p>영상을 분석하거나 직접 회전 기호를 입력하세요. 기록이 없어도 위에서 추천 풀이를 볼 수 있어요.</p>');
    if(n){
      q('review').insertAdjacentHTML('afterbegin',button('adjust',poseLabel(x)+(x.auto?' · 자동 추정':' · 직접 설정')+' 〉','textlink'));
      if(x.diagnostics?.weak)q('review').insertAdjacentHTML('afterbegin','<p class="sa-check">보이는 스티커가 부족해 회전이 빠지거나 잘못 잡혔을 수 있어요. 기호를 눌러 원본과 대조하거나 세 면이 보이게 다시 촬영하세요.</p>'+button('markOnly','영상 보면서 구간 시간 찍기','secondary sa-wide'));
      q('step').oninput=e=>jump(Number(e.target.value));previewStep();
    }
    q('undo').disabled=!x.previous;
    const t=C.trace(start(),seq(x.events));
    const complete=n&&t.complete;
    q('compare').disabled=!complete;
    el('validation',!n?'':`<p class="sa-check ${complete?'ok':''}">${complete?'여섯 면 완성 · 실제 회전 순서와 일치하는지 확인하세요.':'복원 결과가 완성 상태에 도달하지 않았어요. 빠진 회전이나 방향을 수정하세요.'}</p>`);
    if(n&&!complete){
      q('validation').insertAdjacentHTML('beforeend',button('lookBack','빠진 2~4회전 역추적','secondary sa-wide'));
      x.fixes=C.repairs(start(),seq(x.events)).sort((a,b)=>Number(!!x.events[b.i]?.q)-Number(!!x.events[a.i]?.q)).slice(0,6);
      if(x.fixes.length)q('validation').insertAdjacentHTML('beforeend',`<details class="sa-fixes"><summary>한 번 수정해 완성되는 후보 ${x.fixes.length}개</summary>
        <p>실제 회전과 다를 수 있어요. 영상으로 확인한 후보만 적용하세요.</p>
        ${x.fixes.map(({i,take,word},k)=>button('fix',txt((i+1)+'번째 · '+(take?x.events[i].m+' → '+(word||'삭제'):word+' 삽입')),'secondary sa-wide',`data-val="${k}"`)).join('')}</details>`);
    }
  }
  function lookBack(){
    const span=i=>(x.events[i]?.t??x.to)-(x.events[i-1]?.t??x.from);
    x.missing=C.missingTurns(start(),seq(x.events)).sort((a,b)=>span(b.i)-span(a.i)).slice(0,8);
    modal('빠진 회전 역추적',x.missing.length?`<p>완성 상태에서 거꾸로 계산했어요. 실제 풀이와 같은지 확인한 뒤 적용하세요. 후보를 누르면 해당 시점이 열려요.</p>
      ${x.missing.map(({i,word},k)=>button('useMissing',txt((i?i+'번째 뒤':'첫 회전 앞')+' · '+word),'secondary sa-wide',`data-val="${k}"`)).join('')}`:
      '<p>연속으로 빠진 바깥 면 2~4회전을 넣어 완성되는 경로가 없어요. 시작 자세와 물음표 표시를 확인하거나 영상에서 회전이 어긋나기 직전으로 이동해 여기부터 다시를 눌러 주세요.</p>');
  }
  function jump(i){
    x.step=i;previewStep();
    if(video&&!busy){video.pause();video.currentTime=clamp(i?x.events[i-1].t:x.from,0,video.duration)}
  }
  function modal(title,body){
    panel='analyze';sheet(title,`<div id="sa-dialog" class="solve-form">${body}</div>`);
    q('dialog').onclick=e=>{
      const b=e.target.closest('[data-sa]');if(b)act(b.dataset.sa,b.dataset.val);
    };
  }
  function calibrate(){
    video.pause();
    const frame=grab();
    if(!frame)return mediaMessage('영상에서 큐브가 또렷하게 보이는 시점을 골라 주세요.');
    const draft=V.validProfile(profile),order=Array.from(V.palette);
    let selected=order.find(c=>!draft[c])||'w',zoom=true,box,last=null;
    modal('색상 보정',`<p>아래에서 색을 고른 뒤 영상에서 같은 색 스티커 안쪽을 누르세요. 틀린 색만 지정해도 돼요.</p>
      <div class="sa-cal-screen"><canvas id="sa-photo" aria-label="기준색을 고를 영상 화면"></canvas></div>
      <div class="row"><b id="sa-prompt"></b><button class="textlink" id="sa-zoom">전체 화면</button></div>
      <div id="sa-swatches"></div>
      <p id="sa-calInfo" role="status">보정값은 이 기기에만 저장되고 다음 촬영에도 적용돼요.</p>
      <div class="row"><button class="textlink" id="sa-clearColor">선택한 색 지우기</button><button class="textlink" id="sa-resetColors">전체 초기화</button></div>
      <div class="sa-pair">${button('close','취소')}<button class="primary" id="sa-applyColors">보정 적용</button></div>`);
    const photo=q('photo'),ctx=photo.getContext('2d');
    const colorStyle=c=>'rgb('+c.join(',')+')';
    function draw(){
      const axes=[0,1].map(d=>x.points.map(p=>p[d]));
      const ranges=axes.map((values,k)=>{
        const n=k?frame.height:frame.width;
        const a=Math.min(...values),b=Math.max(...values),pad=(b-a)*.15;
        return zoom?[Math.max(0,Math.floor((a-pad)*n)),Math.min(n,Math.ceil((b+pad)*n))]:[0,n];
      });
      box={x:ranges[0][0],y:ranges[1][0]};
      photo.width=Math.max(1,ranges[0][1]-box.x);photo.height=Math.max(1,ranges[1][1]-box.y);
      ctx.putImageData(frame,-box.x,-box.y);
      if(last){
        ctx.beginPath();ctx.arc(last.x-box.x,last.y-box.y,Math.max(4,photo.width*.025),0,Math.PI*2);
        ctx.strokeStyle='#141824';ctx.lineWidth=4;ctx.stroke();ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();
      }
      q('zoom').textContent=zoom?'전체 화면':'큐브 확대';
      q('prompt').textContent=labels[selected]+' 스티커를 누르세요';
      el('swatches',order.map(c=>`<button type="button" data-swatch="${c}" aria-pressed="${c===selected}">
        <i style="background:${inks[c]}"></i>${labels[c]}${draft[c]?`<span style="background:${colorStyle(draft[c])}">✓</span>`:'<span>자동</span>'}</button>`).join(''));
    }
    q('swatches').onclick=e=>{
      const key=e.target.closest('[data-swatch]')?.dataset.swatch;
      if(key){selected=key;draw()}
    };
    photo.onclick=e=>{
      const r=photo.getBoundingClientRect();
      const a=box.x+(e.clientX-r.left)*photo.width/r.width,b=box.y+(e.clientY-r.top)*photo.height/r.height;
      const raw=V.pointColor(frame,a/frame.width,b/frame.height);
      if(Math.max(...raw)<32){q('calInfo').textContent='너무 어두워요. 테두리나 그림자를 피해서 다시 눌러 주세요.';return}
      const test=V.makeModel({...draft,[selected]:raw});
      if(V.palette[V.classify(raw,test)]!==selected){
        q('calInfo').textContent='다른 색과 구분하기 어려워요. 반사광이나 로고를 피해서 다시 눌러 주세요.';return;
      }
      last={x:a,y:b};draft[selected]=raw;
      q('calInfo').textContent=labels[selected]+' 기준색을 읽었어요. '+Object.keys(draft).length+'개 지정 · 원하는 색만 지정한 뒤 적용하세요.';
      selected=order.find(c=>!draft[c])||selected;draw();
    };
    q('zoom').onclick=()=>{zoom=!zoom;draw()};
    q('clearColor').onclick=()=>{delete draft[selected];last=null;draw();q('calInfo').textContent=labels[selected]+'은 자동으로 감지합니다.'};
    q('resetColors').onclick=()=>{for(const c of order)delete draft[c];last=null;selected='w';draw();q('calInfo').textContent='적용하면 보정값이 모두 지워져요.'};
    q('applyColors').onclick=()=>{
      profile=V.validProfile(draft);
      let saved=true;try{localStorage.setItem(colorKey,JSON.stringify(profile))}catch{saved=false}
      closeSheet();drawGrid();el('scanState','');
      toast(saved?'색상 보정 적용 완료 · 회전 분석을 눌러 주세요.':'이번 실행에만 보정값을 적용했어요.');
    };
    draw();
  }
  function editOne(i,proposed=null){
    video?.pause();
    const old=x.events[i],t=old?.t??video?.currentTime??x.events.at(-1)?.t??x.from;
    if(old)jump(i+1);
    const moment=proposed?.time??t;
    modal(old?(i+1)+'번째 회전':'회전 추가',`${video?`<div class="sa-inspect"><video id="sa-cut" muted playsinline></video><div><canvas id="sa-before" width="200" height="200"></canvas><small>회전 직전</small></div></div>
      <div class="sa-framestep">${button('earlier','−1프레임')}<b id="sa-cutTime"></b>${button('later','+1프레임')}</div>
      <input type="range" id="sa-trim" aria-label="영상 대조" min="${Math.max(0,moment-1.5)}" max="${Math.min(video.duration,moment+1.5)}" step=".001" value="${moment}">`:''}
      ${proposed?`<p>수정 후보 · ${txt(proposed.word||'삭제')} ${proposed.word?'기호와 시각을 확인하세요.':'실제 회전이 없었다면 삭제를 누르세요.'}</p>`:''}
      ${old?.gap?'<p>가림 전후의 스티커 상태로 추정한 회전입니다. 영상에서 앞뒤 시점을 확인하세요.</p>':''}
      <label>회전 기호<input id="sa-token" value="${txt(proposed?.word||old?.m||'')}" autocapitalize="off" spellcheck="false" placeholder="R U R'"></label>
      <div class="sa-keys">${C.outer.map(m=>button('key',txt(m),'',`data-val="${txt(m)}"`)).join('')}</div>
      <label>영상 시각 (초)<input id="sa-stamp" type="number" min="0" step=".001" value="${moment.toFixed(3)}"></label>
      <p>회전 여러 개를 띄어 써도 돼요. 시각순으로 정렬됩니다.</p>
      <div class="sa-pair">${old?button('delete','삭제','secondary',`data-val="${i}"`):button('close','취소')}${button('replace','확인','primary',`data-val="${i}"`)}</div>`);
    if(video){
      const v=SolveCapture.duplicate(video,q('cut'));orient(v,true);
      const loc=proposed?.i??(old?i:x.events.filter(e=>e.t<=moment).length);
      renderCube(q('before'),C.run(start(),seq(x.events.slice(0,loc))));
      const seekCut=value=>{
        v.currentTime=clamp(value,0,video.duration);
        q('cutTime').textContent=sec(v.currentTime);q('trim').value=v.currentTime;
      };
      seekCut(moment);
      q('trim').oninput=e=>{seekCut(Number(e.target.value));q('stamp').value=v.currentTime.toFixed(3)};
      q('stamp').onchange=e=>seekCut(Number(e.target.value));
    }
  }
  function bulk(isScr){
    modal(isScr?'스크램블 수정':'풀이 기호 입력',`<p>${isScr?'흰색 위 · 초록색 앞 기준입니다. 변경하면 현재 풀이가 초기화돼요.':'기호는 공백으로 구분하세요. 직접 입력한 동작은 실제 영상 시각을 알 수 없어 구간별 시간을 표시하지 않아요.'}</p>
      <textarea rows="5" autocapitalize="off" spellcheck="false" id="sa-input" aria-label="회전 기호">${txt(isScr?x.scr:seq(x.events).join(' '))}</textarea>
      <div class="sa-pair">${button('close','취소')}${button(isScr?'saveScr':'savePath','적용','primary')}</div>`);
  }
  function gapInfo(events,from,to){
    if(events.length<2||events.some((e,i)=>e.t<=0||i&&e.t<=events[i-1].t))return null;
    let k=1;
    for(let i=2;i<events.length;i++)if(events[i].t-events[i-1].t>events[k].t-events[k-1].t)k=i;
    return {index:k,gap:events[k].t-events[k-1].t,first:from,last:to};
  }
  function comparison(withInput){
    if(busy)return;
    const actual=withInput?seq(x.events):null;
    if(withInput&&!C.trace(start(),actual).complete)return toast('풀이를 먼저 완성하세요.');
    const frame=C.crossFrame(poseList(),cameraPose(),actual,x.cross);
    const {actualStart,ref:{state:initial}}=frame;
    video?.pause();clearReport();const id=solverId;
    const library=Object.fromEntries(['OLL','PLL'].map(k=>[k,bySet.get(k).cases.map(c=>[c.id,c.a.map(a=>a[0])])]));
    el('report','<section class="sa-card"><h2>CFOP 풀이를 탐색하고 있어요…</h2><progress></progress></section>');
    q('report').scrollIntoView({block:'start'});
    const done=res=>{
      if(id!==solverId)return;
      worker?.terminate();worker=null;
      if(res.error||!res.best){el('report','<p>끝까지 풀리는 후보를 찾지 못했어요. 스크램블을 확인하세요.</p>');return}
      x.report={...res,actual,frame};x.replay=0;renderReport();
    };
    const fallback=()=>{if(id!==solverId)return;try{done(C.solve(initial,library,actual,actualStart))}catch(e){done({error:e.message})}};
    try{
      worker=new Worker('solve-core.js');
      worker.onmessage=e=>done(e.data);
      worker.onerror=e=>{e.preventDefault();if(id===solverId){worker?.terminate();worker=null;fallback()}};
      worker.postMessage({start:initial,library,actual,actualStart});
    }catch{fallback()}
  }

  const diff=n=>n>0?'+'+n:String(n);
  const drillIds=()=>x.report?.cases||[];
  function renderReport(){
    const r=x.report,{actual,best,frame}=r,path=best.path;
    const basis=frame.ref,ref=C.trace(basis.state,path),mine=actual&&C.trace(frame.actualStart,actual);
    const basisText=x.cross?'직접 선택':!actual?'기본 기준':frame.uncertain?'추정 불확실':'자동 추정';
    const count=actual?C.metric(actual):0,delta=count-best.cost;
    const gaps=actual&&gapInfo(x.events,x.from,x.to);
    const timed=gaps&&gaps.first<=x.events[0].t&&gaps.last+.001>=x.events.at(-1).t;
    const boundary=i=>!i?x.from:i===actual.length?x.to:x.events[i-1].t;
    const max=Math.max(actual?.length||0,path.length);
    const loss=ref.stages.map((s,i)=>mine?mine.stages[i].moves-s.moves:0);
    const most=loss.indexOf(Math.max(...loss));
    const hints=['아래쪽 엣지 네 개를 놓을 순서를 추천 Cross와 비교하세요.','다음 페어를 미리 찾고 삽입 순서를 바꿔 보세요.','OLL의 시작 방향과 공식을 비교하세요.','PLL 전후의 U 회전을 확인하세요.'];
    const cases=(r.ids||[]).filter((id,i)=>id&&byId.has(id)&&mine.stages[5+i].moves>0);
    r.cases=cases;r.loss=loss.map(n=>Math.max(0,n));
    const track=(kind,title)=>`<div><strong>${title}</strong><canvas id="sa-${kind}" width="340" height="340"></canvas><b id="sa-${kind}Text"></b></div>`;
    const row=(s,i)=>{
      const a=mine?.stages[i],duration=timed?sec(boundary(a.end)-boundary(a.start)):'';
      const line=(t,prefix,p)=>{
        const frames=(p===actual?mine:ref).frames;
        const pairs=i<=4?C.finishedPairs(frames[t.start],frames[t.end],basis.palette):[];
        const slots=pairs.map(pair=>pair.map(k=>labels[k]).join('·')).join(' / ');
        return `<div class="sa-line"><small>${prefix}</small><span>${slots?`<small>${i===0?'Cross + ':''}${slots}</small><br>`:''}${txt(p.slice(t.start,t.end).join(' ')||'Skip')}</span></div>`;
      };
      return `<details class="sa-row"><summary><b>${s.name}</b>${mine?`<span>${a.moves}</span>`:''}<span>${s.moves}</span>${mine?`<span class="${loss[i]>0?'sa-over':''}">${diff(loss[i])}</span>`:''}${timed?`<span>${duration}</span>`:''}</summary>
       ${a?line(a,'나',actual):''}${line(s,'추천',path)}${button('stage','여기부터 보기','textlink',`data-val="${a?a.start:s.start}"`)}</details>`;
    };
    const metric=mine?`<div class="sa-metrics"><div><small>내 풀이</small><b>${count}수</b></div><div><small>추천 풀이</small><b>${best.cost}수</b></div><div><small>차이</small><b>${diff(delta)}수</b></div></div>
      <p>${x.seconds?sec(x.seconds)+' · '+(count/x.seconds).toFixed(2)+' TPS · ':''}전체 회전 ${actual.length-count}회</p>
      <p class="sa-coach">${delta===0?'추천 풀이와 수가 같아요.':delta<0?'내 풀이가 추천보다 '+(-delta)+'수 짧아요.':'추천 풀이보다 '+delta+'수'+(best.cost?' ('+(100*delta/best.cost).toFixed(1)+'%)':'')+' 더 썼어요.'}
      ${loss[most]>0?`<br><b>${C.stageNames[most]} +${loss[most]}수</b> · ${hints[most===0?0:most<5?1:most-3]}`:''}</p>
      ${gaps?button('gap','가장 긴 회전 간격 '+sec(gaps.gap)+' · '+gaps.index+'번째 직후','textlink',`data-val="${gaps.index}"`):''}`:`<div class="sa-score">추천 풀이 <b>${best.cost}수</b></div>`;
    el('report',`${!mine&&x.splits.length===7?splitReport(ref):''}<section class="sa-card">
      <h2>${mine?'내 풀이와 CFOP 비교':'CFOP 추천 풀이'}</h2>${metric}
      <p>같은 스크램블에서 찾은 ${r.checked}개 경로 중 가장 짧은 풀이예요. 전체 최단해는 보장하지 않아요.</p>
      <div class="sa-cross"><b>${labels[basis.bottom]} Cross 최단 ${r.cross.length}수 · ${basisText}</b><div>${txt(r.cross.join(' ')||'Skip')}</div>
      <small>추천 자세 · ${poseLabel(basis)}<br>바깥 면 회전만 사용</small>
      ${frame.uncertain&&mine?'<p>풀이에서 Cross 색을 구분하기 어려워요. 실제로 맞춘 색을 아래에서 바꿀 수 있어요.</p>':''}
      <label>비교할 Cross 색<select id="sa-resultCross">${crossOptions()}</select></label></div>
      <div class="sa-table ${mine?'mine':''} ${timed?'timed':''}"><div class="sa-columns"><b>단계</b>${mine?'<span>나</span>':''}<span>추천</span>${mine?'<span>차이</span>':''}${timed?'<span>시간</span>':''}</div>
      ${ref.stages.map(row).join('')}</div>
      <p class="sa-tiny">단계를 눌러 회전 기호를 확인하세요. 각 단계가 처음 완성된 시점으로 나눠요. 180°·두 층·중간층 회전은 각 1수, x y z는 별도 집계해요.${timed?' 시간은 영상의 회전 감지 시각 기준이에요.':''}</p>
      <details class="sa-all"><summary>추천 풀이 전체 보기</summary><div class="algorithm">${txt(path.join(' ')||'Skip')}</div>${button('copyBest','복사','textlink')}</details>
      ${mine?`<div class="sa-actions">${button('save','내 기록에 저장','primary','id="sa-store"')}</div>`:''}
      ${cases.length?button('drill',cases.map(id=>txt(byId.get(id).name)).join(' · ')+' 연습','secondary sa-wide'):''}
      </section>
      <section class="sa-card" id="sa-replay"><h2>3D 돌려보기</h2>
      ${video&&timed?'<video id="sa-sync" playsinline muted></video>':''}
      <div class="sa-cubes">${mine?track('mine','내 풀이'):''}${track('best','추천 풀이')}</div>
      <input type="range" min="0" max="${max}" value="0" id="sa-position" aria-label="3D 비교 위치">
      <div class="sa-pair sa-transport">${button('prev','이전')}${button('animate','재생','primary','id="sa-animate"')}${button('next','다음')}</div>
      <p class="sa-tiny">${mine?'같은 순번의 회전을 나란히 표시해요. ':''}${video&&timed?'영상은 내 풀이의 각 회전 시점에 맞춰요.':''}</p></section>`);
    const sync=q('sync')&&SolveCapture.duplicate(video,q('sync'));
    if(sync)orient(sync,true);
    function show(k){
      const i=x.replay=clamp(k,0,max);q('position').value=i;
      function paint(name,t,p){
        const step=Math.min(i,p.length);
        renderCube(q(name),t.frames[step],null,0,basis.palette);
        q(name+'Text').textContent=step+'/'+p.length+'　'+(p[step-1]||'시작');
      }
      if(mine)paint('mine',mine,actual);
      paint('best',ref,path);
      if(sync)sync.currentTime=i?x.events[Math.min(actual.length,i)-1].t:x.from;
    }
    r.show=show;
    q('resultCross').onchange=e=>{
      x.cross=e.target.value;keep();showBasis();comparison(!!actual);
    };
    const motions=paths=>paths.map(m=>readMoves(m,3)[0]),aMoves=motions(actual||[]),bMoves=motions(path);
    r.tween=(i,f)=>{
      const ease=f*f*(3-2*f);
      if(aMoves[i])renderCube(q('mine'),mine.frames[i],aMoves[i],ease,basis.palette);
      if(bMoves[i])renderCube(q('best'),ref.frames[i],bMoves[i],ease,basis.palette);
    };
    q('position').oninput=e=>{stopReplay();show(Number(e.target.value))};show(x.replay);
  }
  function stopReplay(){
    if(anim&&q('position')&&x?.report)x.report.show(x.replay);
    cancelAnimationFrame(anim);anim=0;el('animate','재생');
  }
  function toggleReplay(){
    if(anim)return stopReplay();
    const r=x.report,limit=Number(q('position').max);
    if(x.replay>=limit)r.show(0);
    let last=0;
    const tick=t=>{
      if(r!==x.report||!q('position'))return stopReplay();
      if(!last)last=t;
      if(t-last>=480){r.show(x.replay+1);last=t}
      if(x.replay>=limit)return stopReplay();
      r.tween(x.replay,clamp((t-last)/375,0,1));
      anim=requestAnimationFrame(tick);
    };
    el('animate','정지');anim=requestAnimationFrame(tick);
  }
  function history(){
    const rows=state.solves,loss=C.stageNames.map((_,i)=>rows.reduce((n,r)=>n+(r.loss[i]||0),0));
    const worst=loss.indexOf(Math.max(...loss));
    const repeats=rows.flatMap(r=>r.ids);
    const ids=[...new Set(repeats.filter((id,i)=>repeats.indexOf(id)!==i))];
    x.repeated=ids;
    modal('내 솔빙 기록',`<p>저장한 최근 30개 풀이를 기기에 보관해요. 기록을 열면 현재 풀이와 영상이 닫혀요.</p>
      ${loss[worst]?`<div class="sa-coach">추천보다 더 쓴 수가 가장 많이 쌓인 단계는 <b>${C.stageNames[worst]}</b>예요. 누적 +${loss[worst]}수</div>`:''}
      ${ids.length?button('repeated','반복된 OLL · PLL '+ids.length+'개 연습','secondary sa-wide'):''}
      ${rows.map((s,i)=>`<div class="sa-history">${button('load',`<b>${new Date(s.stamp*1000).toLocaleDateString('ko-KR')} · ${s.events.length?C.metric(s.events.map(e=>e[0]))+'수':'구간 기록'} ${s.seconds?' · '+sec(s.seconds):''}</b><small>${txt(s.scr)}</small>`,'',`data-val="${i}"`)}${button('erase','삭제','textlink',`data-val="${i}"`)}</div>`).join('')||'<p>아직 저장한 풀이가 없어요.</p>'}`);
  }
  function closeVideo(){
    if(!video)return;
    video.pause();video.onerror=null;video.onloadedmetadata=null;
    if(!video.clip){URL.revokeObjectURL(video.src);video.removeAttribute('src');video.load()}
    video=null;q('player')?.replaceChildren();if(q('media'))q('media').hidden=true;q('sync')?.parentElement.remove();
    for(const k of ['file','camera'])if(q(k))q(k).value='';
    mediaMessage('');
  }
  function act(op,val){
    const i=Number(val);
    if(busy&&op!=='cancelScan')return;
    try{
      switch(op){
        case 'close':return closeSheet();
        case 'adjust':q('basis').open=true;q('basis').scrollIntoView({block:'start'});return;
        case 'new':
          if(x.events.length||x.splits.length||video)return modal('새 스크램블',`<p>저장하지 않은 풀이와 현재 영상을 닫고 새 문제를 만들까요?</p><div class="sa-pair">${button('close','취소')}${button('reset','새 문제','primary')}</div>`);
          return act('reset');
        case 'reset':if(panel==='analyze')closeSheet();forget();render();return;
        case 'history':return history();
        case 'saveTimes':case 'save':{
          const data={...serialize(),stamp:Math.floor(Date.now()/1000),loss:x.report.loss,ids:drillIds()};
          if(op==='saveTimes'){data.events=[];data.seconds=data.splits[6]-data.from}
          state.solves.unshift(data);state.solves.length=Math.min(30,state.solves.length);save();
          q('store').disabled=true;el('store','저장 완료');
          q('root').querySelector('[data-sa=history]').innerHTML=icon('book',16)+'내 기록 '+state.solves.length;return;
        }
        case 'load':{
          const data=decode(state.solves[i]);if(!data)return;
          closeSheet();forget();Object.assign(x,data);keep();render();comparison(x.events.length>0);return;
        }
        case 'erase':return modal('기록 삭제',`<p>이 풀이를 기록에서 지울까요?</p><div class="sa-pair">${button('close','취소')}${button('eraseYes','삭제','primary',`data-val="${i}"`)}</div>`);
        case 'eraseYes':state.solves.splice(i,1);save();q('root').querySelector('[data-sa=history]').innerHTML=icon('book',16)+'내 기록 '+state.solves.length;return history();
        case 'drill':case 'repeated':leave();return launchSession((op==='drill'?drillIds():x.repeated).map(id=>byId.get(id)).filter(Boolean));
        case 'editScr':return bulk(true);
        case 'copy':return copy(x.scr);
        case 'copyBest':return copy(x.report.best.path.join(' '));
        case 'reference':return comparison(false);
        case 'capture':
          video?.pause();
          if(SolveCapture.available())return SolveCapture.open(useClip,mediaMessage,profile);
          return act('native');
        case 'native':case 'file':{
          const input=q(op==='native'?'camera':'file');
          input.value='';video?.pause();return input.click();
        }
        case 'remove':return closeVideo();
        case 'markOnly':
          if(!video)return toast('영상을 먼저 불러오세요.');
          video.pause();video.currentTime=x.from;q('markers').open=true;q('media').scrollIntoView();return;
        case 'split':{
          const t=video.currentTime;
          if(t<(x.splits.at(-1)??x.from)||t>x.to)return toast('이전 단계 이후, 끝 시각 이내에서 선택하세요.');
          x.splits.push(t);clearReport();refreshSplits();keep();
          if(x.splits.length===7)video.pause();return;
        }
        case 'unsplit':x.splits.pop();clearReport();refreshSplits();keep();return;
        case 'jumpSplit':video.pause();video.currentTime=x.splits[i];return;
        case 'from':case 'to':
          video.pause();x[op]=video.currentTime;x.splits=[];
          x.seconds=Number(Math.max(0,x.to-x.from).toFixed(3));q('duration').value=x.seconds;
          rangeLabels();drawGrid();clearReport();keep();return;
        case 'play':if(video.paused)video.play().catch(()=>mediaMessage('연속 재생을 시작할 수 없어요. 위치 막대로 화면을 옮긴 뒤 회전 분석을 눌러 보세요.'));else video.pause();return;
        case 'nextFrame':case 'backFrame':
          video.pause();video.currentTime=video.step?video.step(op==='nextFrame'?1:-1):clamp(video.currentTime+(op==='nextFrame'?1:-1)/(x.fps||60),0,video.duration);return;
        case 'face':
          if(x.active.includes(i)){
            if(x.active.length===1)return toast('한 면 이상 선택하세요.');
            x.active=x.active.filter(k=>k!==i);
          }else x.active.push(i);
          faceButtons();drawGrid();return;
        case 'anchor':anchor();return drawGrid();
        case 'clockwise':case 'counterclock':return rotateVideo(op==='clockwise'?1:-1);
        case 'calibrate':return calibrate();
        case 'locate':return locateFrame();
        case 'resetGrid':x.anchors=[];x.active=[0,1,2];faceButtons();x.points=V.initial(q('grid').width,q('grid').height);return drawGrid();
        case 'scan':case 'continue':return scan(op==='continue');
        case 'cancelScan':return cancelScan();
        case 'manual':return bulk(false);
        case 'add':return editOne(-1);
        case 'move':return editOne(i);
        case 'earlier':case 'later':{
          q('trim').value=Number(q('trim').value)+(op==='earlier'?-1:1)/(x.fps||60);
          q('trim').dispatchEvent(new Event('input'));return;
        }
        case 'lookBack':return lookBack();
        case 'useMissing':case 'fix':{
          const fix=(op==='fix'?x.fixes:x.missing)[i],prev=x.events[fix.i-1]?.t??x.from,next=x.events[fix.i]?.t??Math.max(prev,x.to);
          x.insertion=fix.i;
          return editOne(fix.take?fix.i:-2,{...fix,time:fix.take?next:(prev+next)/2});
        }
        case 'key':q('token').value=val;return;
        case 'saveScr':case 'savePath':{
          const path=C.norm(q('input').value);
          if(op==='saveScr'){
            if(!path.length)throw Error('스크램블을 입력하세요.');
            C.fromScramble(path,x.bottom,x.front);
            const {bottom,front,auto,cross}=x;closeSheet();forget();Object.assign(x,{bottom,front,auto,cross,scr:path.join(' ')});keep();render();return;
          }
          snapshot();x.events=path.map(m=>({m,t:0,q:false}));x.step=path.length;x.diagnostics=null;
          closeSheet();invalidate();return;
        }
        case 'replace':case 'delete':{
          const drop=op==='delete',tokens=drop?[]:C.norm(q('token').value);
          if(!drop&&!tokens.length)throw Error('회전 기호를 입력하세요.');
          if(x.events.length+tokens.length-(i>=0?1:0)>500)throw Error('500회 이내로 입력하세요.');
          const t=Number(q('stamp').value);
          if(!Number.isFinite(t)||t<0||t>(video?.duration||86400))throw Error('시각을 확인하세요.');
          snapshot();
          const gap=i===-2&&tokens.length>1;
          const left=x.events[x.insertion-1]?.t??x.from,right=x.events[x.insertion]?.t??x.to;
          const radius=gap?Math.max(0,Math.min(t-left,right-t)):0;
          const inserted=tokens.map((m,k)=>({m,t:t+radius*(2*(k+1)/(tokens.length+1)-1),q:gap,gap}));
          x.events.splice(i===-2?x.insertion:i<0?x.events.length:i,i<0?0:1,...inserted);x.events.sort((a,b)=>a.t-b.t);
          x.step=drop?i:x.events.indexOf(inserted.at(-1))+1;
          closeSheet();invalidate();return;
        }
        case 'undo':
          if(x.previous){Object.assign(x,x.previous);x.previous=null;q('duration').value=x.seconds||'';invalidate()}return;
        case 'unsure':{
          let k=x.events.findIndex((e,j)=>e.q&&j>=x.step);if(k<0)k=x.events.findIndex(e=>e.q);
          if(k>=0)editOne(k);return;
        }
        case 'gaps':{
          if(!video)return toast('원본 영상을 다시 불러오세요.');
          const list=x.diagnostics.missing;
          video.pause();video.currentTime=list.find(t=>t>video.currentTime+.1)??list[0];q('media').scrollIntoView();return;
        }
        case 'analyze':
          if(x.events.some(e=>e.q)&&!x.confirmed)return modal('회전 확인',`<p>물음표와 ↔ 표시가 있는 회전은 불확실해요. 실제 풀이와 일치하는지 확인했나요?</p><div class="sa-pair">${button('close','다시 보기')}${button('checked','확인했어요','primary')}</div>`);
          return comparison(true);
        case 'checked':x.confirmed=true;closeSheet();return comparison(true);
        case 'prev':case 'next':stopReplay();return x.report.show(x.replay+(op==='next'?1:-1));
        case 'animate':return toggleReplay();
        case 'stage':case 'gap':stopReplay();x.report.show(i);q('replay').scrollIntoView({block:'start'});return;
      }
    }catch(e){toast(e.message||'입력값을 확인하세요.')}
  }
  return {section,mount,leave,restore,forget};
})();
