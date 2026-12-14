'use strict';
const modeNames={recall:'공식 회상',identify:'이름 퀴즈',focus:'유사 집중',sides:'PLL 양면'};
let practiceMode='recall',folderIndex=-1,focusId='',focusCount=3;
const activeFolder=()=>state.folders[folderIndex];
const uniqCases=(ids,limit=library.length)=>Array.isArray(ids)?[...new Set(ids.filter(id=>byId.has(id)))].slice(0,limit):[];
function restorePractice(v,data){
  for(const item of Array.isArray(data.folders)?data.folders:[]){
    const name=typeof item?.name==='string'?item.name.trim().slice(0,40):'';
    const ids=uniqCases(item?.ids);
    if(name&&ids.length)v.folders.push({name,ids});
  }
  const x=data.session;
  if(!x||!Object.hasOwn(modeNames,x.mode)||!Array.isArray(x.items)||!Number.isInteger(x.i)||x.i<0||x.i>=x.items.length)return;
  const initial=uniqCases(x.initial);
  if(!initial.length||x.items.length>library.length*2+100)return;
  const valid=new Set(initial);
  if(!x.items.every(id=>valid.has(id)))return;
  const currentCase=byId.get(x.items[x.i]);
  if(x.mode==='sides'&&initial.some(id=>byId.get(id).parent.id!=='PLL'))return;
  const choices=uniqCases(x.choices,4);
  if(x.mode!=='recall'&&(choices.length<2||!choices.includes(currentCase.id)))return;
  const number=n=>Number.isSafeInteger(n)&&n>=0&&n<1e12?n:0;
  const session={initial,items:x.items.slice(),i:x.i,mode:x.mode,choices,repeat:uniqCases(x.repeat),
    pick:choices.includes(x.pick)?x.pick:null,turn:number(x.turn)%4,hint:Math.min(2,number(x.hint)),
    ms:x.ms==null?null:number(x.ms),solve:x.solve==null?null:number(x.solve)};
  for(const k of ['elapsed','answered','score','total','measured'])session[k]=number(x[k]);
  for(const k of ['endless','setup','random','shown'])session[k]=x[k]===true;
  if(session.mode!=='recall')session.shown=!!session.pick;
  v.session=session;
}
function rememberSession(){
  const d=drill;
  if(!d)return;
  if(!d.items[d.i])state.session=null;
  else{
    const ids=list=>Array.from(list,c=>c.id);
    const now=performance.now();
    const base=d.endless||d.mode==='focus'?d.initial:new Set(d.items);
    state.session={mode:d.mode,target:d.target,runCount:d.runCount,reason:d.reason,lab:d.lab,initial:ids(base),items:ids(d.items),repeat:ids(d.repeat),choices:ids(d.choices||[]),
      pick:d.pick||null,i:d.i,random:d.random,turn:d.turn,setup:d.setup,hint:d.hint,shown:d.shown,
      ms:d.ms,solve:d.solveStart==null?d.solve:Math.round(now-d.solveStart),
      elapsed:Math.round(d.elapsed+(d.run==null?0:now-d.run)),endless:d.endless,score:d.score,
      answered:d.answered||0,total:d.total,measured:d.measured};
  }
  save();
}
function pausePractice(){
  rememberSession();drill=null;render();window.scrollTo(0,0);
}
function resumePractice(){
  const s=state.session;
  if(!s)return;
  const cases=ids=>ids.map(id=>byId.get(id));
  drill={...s,items:cases(s.items),initial:cases(s.initial),repeat:new Set(cases(s.repeat)),choices:cases(s.choices),
    ready:false,run:null,solveStart:null};
  tab='train';render();window.scrollTo(0,0);
}
function resumeCard(){
  const s=state.session;
  if(!s)return '';
  return `<section class="resume-card"><div><b>${modeNames[s.mode]} · ${s.answered+1} / ${s.endless?'∞':s.items.length}</b>
    <small>새 연습을 시작하면 이 기록이 교체돼요.</small></div>${btn('resume',icon('play',14)+'이어하기','secondary')}</section>`;
}
function persistPractice(){
  if(typeof drill==='undefined'||!drill)return;
  if(drill.run!=null){drill.elapsed+=performance.now()-drill.run;drill.run=null}
  rememberSession();
}
window.addEventListener('pagehide',persistPractice);
document.addEventListener('visibilitychange',()=>{if(document.hidden)persistPractice()});

// Progressively expose a prefix and always leave the last move hidden.
function hintMoves(c){
  const alg=expandedNotation(mainAlg(c)||'');
  if(!alg)return [];
  const moves=canPlay(c)?readMoves(alg,Number(c.parent.p[0]),leftMode(c)):null;
  if(moves)return moves.map(m=>m.label);
  return alg.replaceAll('/',' / ').replace(/[()]/g,' ').trim().split(/\s+/).filter(Boolean);
}
function hintPanel(c){
  const tokens=hintMoves(c),n=tokens.length;
  if(n<2)return '';
  const {turn,hint}=drill;
  const count=Math.min(hint*3,n-1);
  const label=hint?'다음 힌트':'부분 힌트';
  return `<div class="hint-box">${hint?`<div class="algorithm" aria-live="polite">${turn?handText(c,unturn(turn))+' ':''}${txt(tokens.slice(0,count).join(' '))} <span>···</span></div><small>힌트를 본 문제는 오늘 다시 복습해요.</small>`:''}
    ${hint<2&&count<n-1?btn('hint',icon('eye',16)+label,'textlink'):''}</div>`;
}
function giveHint(){
  const d=drill,c=d?.items[d.i];
  if(!c||d.mode!=='recall'||d.shown||d.hint>=2)return;
  if(!d.hint){
    const r=state.reviews[c.id]??=blankReview();
    r.assisted=Date.now();
    r.due=today();
  }
  d.hint++;rememberSession();render();
}
function prioritize(cases){
  return cases.sort((a,b)=>(state.reviews[b.id]?.assisted||0)-(state.reviews[a.id]?.assisted||0));
}
function distanceTo(c,b){
  if(!c.pic.startsWith('cases/')&&b.pic.length===c.pic.length){
    let n=0;
    for(let i=1;i<c.pic.length;i++)if(c.pic[i]!==b.pic[i])n++;
    return n;
  }
  return +(b.g!==c.g)*2+ +(b.sub!==c.sub);
}
function similarCases(c,list=c.parent.cases){
  return list.filter(b=>b!==c).map(b=>[distanceTo(c,b),b]).sort((a,b)=>a[0]-b[0]).map(([,b])=>b);
}
function distinctNames(list,limit){
  const names=new Set(),pics=new Set(),out=[];
  for(const c of list){
    if(names.has(c.name)||pics.has(c.pic))continue;
    names.add(c.name);pics.add(c.pic);out.push(c);
    if(out.length===limit)break;
  }
  return out;
}
function choicesFor(c,d){
  if(d.mode==='focus')return shuffled(d.initial);
  const peers=c.parent.cases;
  let choices=distinctNames([c,...shuffled(peers)],4);
  if(choices.length<4){
    const rest=sets.filter(s=>s.ready&&s.p===c.parent.p&&s!==c.parent).flatMap(s=>s.cases);
    choices=distinctNames([...choices,...shuffled(rest)],4);
  }
  return shuffled(choices);
}
function focusGroup(){
  const direct=drillPool==='select'?poolOf('select'):[];
  if(direct.length>=2&&direct.length<=4)return distinctNames(direct,4);
  const seed=current.cases.find(c=>c.id===focusId)||current.cases.find(incorrect)||current.cases[0];
  return distinctNames([seed,...similarCases(seed)],focusCount);
}
function alternate(group,size,previous){
  const items=[];
  while(items.length<size){
    const row=shuffled(group);
    if(row.length>1&&row[0]===previous)[row[0],row[1]]=[row[1],row[0]];
    items.push(...row);previous=row.at(-1);
  }
  return items.slice(0,size);
}
function focusOptions(list){
  const manual=drillPool==='select'&&poolOf('select').length>=2&&poolOf('select').length<=4;
  return `<div class="focus-options">${manual?btn('autoFocus','자동 추천으로 돌아가기','textlink'):
    `<label for="anchor">기준 케이스</label><div class="row"><select id="anchor">${current.cases.map(c=>`<option value="${txt(c.id)}" ${list[0]===c?'selected':''}>${txt(c.name)}</option>`).join('')}</select>
    <div class="choices">${[2,3,4].map(n=>btn('focusCount',n+'개',list.length===n?'on':'','',n,n>current.cases.length?'disabled':'')).join('')}</div></div>`}
    <div class="focus-group">${list.map(c=>`<div>${diagram(c)}${txt(c.name)}</div>`).join('')}</div>
    <p>${manual?'직접 고른 케이스를 번갈아 출제해요.':'비슷한 모양을 번갈아 출제해요. 직접 2~4개를 골라도 돼요.'}</p></div>`;
}
function trainingList(){
  if(practiceMode==='focus')return focusGroup();
  if(activeFolder())return activeFolder().ids.map(id=>byId.get(id));
  return poolOf(drillPool);
}
function trainingOptions(){
  const list=trainingList(),n=list.length,focus=practiceMode==='focus',folder=activeFolder();
  const source=folder?list:current.cases,canTurn=source.some(rotatable);
  const amount=state.length?(focus?state.length:Math.min(n,state.length))+'문제':'무제한 연습';
  const range=folder?`<div class="folder-active"><b>${txt(folder.name)} · ${n}개</b>${btn('clearFolder','세트로 복귀','textlink')}</div>`:
    `<div class="choices pools">${Object.entries(pools).map(([id,name])=>btn('pool',name+' <b>'+fmt(poolOf(id).length)+'</b>',drillPool===id?'on':'','',id)).join('')}</div>`;
  return resumeCard()+(folder?'':cover()+setRow())+`<section class="practice config">
    <div class="row"><h2>암기 연습</h2><div class="row">${!folder?btn('selectCases','케이스 고르기','textlink'):''}${btn('folders',icon('folder',17)+'내 폴더','textlink')}</div></div>
    ${advancedTraining(n,focus)}
    <div class="choices modes">${Object.entries(modeNames).map(([id,name])=>btn('mode',name,id===practiceMode?'on':'','',id,`aria-pressed="${id===practiceMode}"`)).join('')}</div>
    ${practiceMode==='sides'?'<p>앞면과 오른쪽 면만 보고 PLL 이름을 맞혀 보세요.</p>':practiceMode==='identify'?'<p>그림에 맞는 케이스 이름을 고르세요. 암기 체크는 그대로 유지돼요.</p>':''}
    ${focus?focusOptions(list):range}
    <h3>문제 수</h3><div class="choices lengths">${[10,20,50,0].map(k=>btn('length',k?k+'개':'무제한',state.length===k?'on':'','',k)).join('')}</div>
    ${switchRow('rotate','랜덤 방향 · AUF',!canTurn)}
    ${!canTurn?'<p>윗면 그림이 있는 2×2·3×3 세트에서 사용할 수 있어요.</p>':''}
    ${switchRow('timing','인식 시간 측정')}
    ${switchRow('openSetup','세팅 공식 펼쳐 두기',!source.some(c=>c.s))}
    ${!focus?switchRow('retry','틀린 문제 다시 출제'):''}
    <div class="start-row">${btn('start',icon('play',16)+(n>=(focus?2:1)?amount+' 시작하기':'연습할 케이스가 없어요'),'primary','','',n<(focus?2:1)?'disabled':'')}</div>
  </section>`;
}
function setPracticeMode(mode){
  if(mode==='sides'||mode==='focus')folderIndex=-1;
  if(mode==='sides'){
    current=bySet.get('PLL');state.set='PLL';resetFilters();save();
    if(!poolOf(drillPool).length||drillPool==='miss')drillPool='all';
  }
  practiceMode=mode;render();
}

// The stored side bands run across the top, bottom, left and right of a top view.
// Read each face left to right as seen from outside, starting at the front.
function pllFaces(c,turn){
  const sides=[1,3,0,2].map((side,i)=>[0,1,2].map(k=>c.pic[10+side+4*(i===1||i===2?2-k:k)]));
  return [sides[turn],sides[(turn+1)%4]];
}
function twoSides(c,turn){
  const faces=pllFaces(c,turn);
  const panels=faces.map((row,i)=>{
    let stickers='';
    for(let y=0;y<3;y++)for(let x=0;x<3;x++){
      const color=y===0?row[x]:i===0?'g':'o';
      stickers+=`<rect x="${x*34+1.8}" y="${y*34+1.8}" width="30.4" height="30.4" rx="3.5" fill="${inks[color]}"/>`;
    }
    return `<g transform="${i?'matrix(1 -.24 0 1 105 27.48)':'matrix(1 .24 0 1 3 3)'}"><rect width="102" height="102" rx="3" fill="#1b2639"/>${stickers}</g>`;
  });
  return `<svg viewBox="0 0 210 133" class="two-sides" role="img" aria-label="앞면과 오른쪽 면">${panels.join('')}</svg>`;
}
function quizHeader(c){
  const d=drill;
  return `<div class="row quiz-header"><b>${txt(d.mode==='recall'?c.parent.label:modeNames[d.mode])}　${(d.answered||0)+1} / ${d.endless?'∞':d.items.length}</b>
    <div class="row">${btn('pause','저장 후 나가기','textlink')}${btn('end','종료','secondary','연습 종료')}</div></div>${challengeMeter()}`;
}
function recognitionView(c){
  const d=drill,correct=d.pick===c.id;
  const image=d.mode==='sides'?twoSides(c,d.turn):`<div class="question" style="--turn:${d.turn*90}deg">${diagram({...c,name:'문제'})}</div>`;
  const feedback=d.shown?`<h2 class="feedback ${correct?'right':'missed'}">${correct?'정답이에요':'정답은 '+txt(c.name)}${d.ms==null?'':' · '+seconds(d.ms)}</h2>`:
    `<p>${state.options.timing?'<span id="recognition"></span>':'케이스 이름을 고르세요.'}</p>`;
  const answers=d.choices.map((item,i)=>{
    const isRight=d.shown&&item===c,isWrong=d.shown&&!correct&&item.id===d.pick;
    const mark=isRight?icon('check',17):isWrong?icon('close',17):'';
    return btn('chooseName',mark+txt(item.name),isRight?'correct':isWrong?'incorrect':'','',i,d.shown?'disabled':'');
  }).join('');
  const retry=!correct&&state.options.retry&&d.mode!=='focus'&&!d.repeat.has(c);
  const after=d.shown?`<div class="after-quiz">
    ${btn('nextName',d.i===d.items.length-1&&!d.endless&&!retry?'결과 보기':'다음 문제','primary')}
    <details class="review-answer"><summary>${txt(c.name)} · 전체 모양과 공식</summary>
    <div class="question" style="--turn:${d.turn*90}deg">${diagram(c)}</div>
    <div class="algorithm">${d.turn?unturn(d.turn)+' ':''}${formula(c)}</div>
    ${canPlay(c)?playButton(c):''}</details></div>`:'';
  return `<section class="practice quiz name-quiz">${quizHeader(c)}${image}${feedback}
    ${!d.shown?setupDetails(c,d.turn,d.setup):''}
    <div class="name-options">${answers}</div>${after}</section>`;
}
function recordName(index){
  const d=drill;
  if(!d||d.shown||d.mode==='recall'||!d.choices[index])return;
  const c=d.items[d.i],r=state.reviews[c.id]??=blankReview(),day=state.days[today()]??=blankDay();
  d.pick=d.choices[index].id;
  stopRecognition();
  d.shown=true;
  if(d.pick!==c.id)d.reason='shape';
  logPerformance(c,d.pick===c.id,d,true);
  r.tries++;day.tries++;
  if(d.ms!=null){day.timed++;day.ms+=d.ms}
  if(d.pick===c.id){day.ok++;r.confused=0}
  else{r.wrong++;r.confused=Date.now()}
  rememberSession();render();
}
function stopRecognition(){
  const d=drill,now=performance.now();
  if(d.solveStart!=null){d.solve=Math.round(now-d.solveStart);d.solveStart=null}
  if(d.run!=null){d.elapsed+=now-d.run;d.run=null}
  if(state.options.timing&&d.elapsed>0)d.ms=Math.round(d.elapsed);
}
function practiceStart(list=trainingList(),length=state.length,mode=practiceMode,priority=false){
  if(!list.length)return;
  const order=shuffled(list);
  if(priority)prioritize(order);
  const items=mode==='focus'?alternate(list,length||list.length):order.slice(0,length||list.length);
  drill={mode,items,initial:list,endless:!length,i:0,score:0,repeat:new Set(),shown:false,total:0,measured:0};
  nextQuestion();
}
function advanceQuestion(ok){
  const d=drill,c=d.items[d.i];
  if(!d.shown||!c)return;
  if(d.mode==='recall')markProgress(c,ok,true);
  if(d.ms!=null){d.measured++;d.total+=d.ms}
  if(ok){if(d.mode!=='recall'||!d.hint)d.score++}
  else if(state.options.retry&&d.mode!=='focus'&&!d.repeat.has(c)){
    d.repeat.add(c);d.items.splice(d.i+3,0,c);
  }
  d.i++;d.answered=(d.answered||0)+1;
  if(d.target){
    d.runCount=ok&&!d.hint?d.runCount+1:0;state.bestRun=Math.max(state.bestRun,d.runCount);
    if(d.runCount>=d.target){d.endless=false;d.items.length=d.i}
  }
  nextQuestion();render();window.scrollTo(0,0);
}

let folderDraft;
function folderSheet(){
  panel='folders';
  const rows=state.folders.map((f,i)=>{
    const tags=[...new Set(f.ids.map(id=>byId.get(id).parent.label))];
    return `<div class="row folder-item">${btn('openFolder',icon('folder',19)+`<span>${txt(f.name)}<small>${f.ids.length}개 · ${txt(tags.slice(0,3).join(' / '))}${tags.length>3?' 외':''}</small></span>`,'folder-name','',i)}
      ${btn('editFolder','편집','secondary','',i)}</div>`;
  }).join('');
  sheet('내 연습 폴더',`<p>여러 세트의 케이스를 한 폴더에 모아 공식 회상이나 이름 퀴즈로 연습하세요.</p>
    ${btn('editFolder',icon('folder',18)+'새 폴더 만들기','primary','','-1')}${rows}`);
}
function folderEditor(index){
  const source=state.folders[index];
  folderDraft={index,ids:new Set(source?.ids||[]),limit:30,only:false};
  panel='folderEdit';
  sheet(source?'폴더 편집':'새 연습 폴더',`<label for="folderName">폴더 이름</label>
    <input id="folderName" type="text" maxlength="40" placeholder="예) 이번 주에 외울 공식" value="${txt(source?.name||'')}">
    <div class="row folder-filter"><select id="folderSet" aria-label="세트 고르기">
    <option value="">모든 세트</option>${sets.map(s=>`<option value="${txt(s.id)}" ${!source&&s===current?'selected':''}>${txt(s.p+' · '+s.label)}</option>`).join('')}</select>
    ${btn('folderOnly','선택한 항목','secondary','','','aria-pressed="false"')}</div>
    <div class="query">${icon('search')}<input id="folderSearch" type="search" placeholder="이름 또는 유형 검색" aria-label="폴더 케이스 검색"></div>
    <div id="folderResults"></div><div class="stick row">${source?btn('deleteFolder','삭제','secondary'):btn('folders','취소','secondary')}${btn('saveFolder','','primary')}</div>`);
  const change=()=>{folderDraft.limit=30;folderResults()};
  $('#folderSet').onchange=change;$('#folderSearch').oninput=change;folderResults();
}
function folderResults(){
  const d=folderDraft,query=norm($('#folderSearch').value);
  const set=bySet.get($('#folderSet').value);
  const src=d.only?[...d.ids].map(id=>byId.get(id)):set?set.cases:library;
  const rows=query?src.filter(c=>norm([c.parent.p,c.parent.label,c.name,c.g,c.sub,searchAlias(c.g)].join(' ')).includes(query)):src;
  $('#folderResults').innerHTML=rows.slice(0,d.limit).map(c=>
    btn('folderCase',diagram(c)+`<span><b>${txt(c.name)}</b><small>${txt(c.parent.p+' · '+c.parent.label+' · '+(label(c)||''))}</small></span>${icon('check',18)}`,'result selectable','',c.id,`aria-pressed="${d.ids.has(c.id)}"`)).join('')+
    (rows.length?more(rows.length,d.limit,'folderMore'):'<p>표시할 케이스가 없어요.</p>');
  updateFolderCount();
}
function updateFolderCount(){
  $('[data-act=saveFolder]').textContent=fmt(folderDraft.ids.size)+'개 저장';
}
function saveFolder(){
  const {index,ids}=folderDraft;
  const name=$('#folderName').value.trim();
  if(!name){$('#folderName').focus();return toast('폴더 이름을 적어 주세요.')}
  if(!ids.size)return toast('케이스를 하나 이상 골라 주세요.');
  const folder={name,ids:[...ids]};
  if(index<0)state.folders.push(folder);else state.folders[index]=folder;
  save();folderSheet();render();
}
function practiceAction(act,val){
  switch(act){
    case 'mode':setPracticeMode(val);break;
    case 'focusCount':focusCount=Number(val);render();break;
    case 'autoFocus':drillPool='all';render();break;
    case 'hint':giveHint();break;
    case 'pause':pausePractice();break;
    case 'resume':resumePractice();break;
    case 'chooseName':recordName(Number(val));break;
    case 'nextName':if(drill?.shown)advanceQuestion(drill.pick===drill.items[drill.i].id);break;
    case 'folders':folderSheet();break;
    case 'editFolder':folderEditor(Number(val));break;
    case 'folderOnly':{
      const only=folderDraft.only=!folderDraft.only;
      $('[data-act=folderOnly]').setAttribute('aria-pressed',only);
      $('#folderSet').disabled=only;$('#folderSearch').value='';
      folderDraft.limit=30;folderResults();break;
    }
    case 'folderMore':folderDraft.limit+=50;folderResults();break;
    case 'folderCase':{
      const d=folderDraft;
      if(d.ids.has(val))d.ids.delete(val);else d.ids.add(val);
      if(d.only)folderResults();
      else{
        $('#folderResults [data-val="'+CSS.escape(val)+'"]').setAttribute('aria-pressed',d.ids.has(val));
        updateFolderCount();
      }
      break;
    }
    case 'saveFolder':saveFolder();break;
    case 'openFolder':
      folderIndex=Number(val);
      if(!['identify','recall'].includes(practiceMode))practiceMode='recall';
      closeSheet();render();window.scrollTo(0,0);break;
    case 'clearFolder':folderIndex=-1;render();break;
    case 'deleteFolder':
      panel='folderDelete';
      sheet('폴더 삭제',`<p>‘${txt(state.folders[folderDraft.index].name)}’ 폴더를 삭제할까요? 케이스의 학습 기록은 유지돼요.</p>
        <div class="row">${btn('editFolder','취소','secondary big','',folderDraft.index)}${btn('confirmFolderDelete','폴더 삭제','primary')}</div>`);break;
    case 'confirmFolderDelete':
      state.folders.splice(folderDraft.index,1);folderIndex=-1;save();folderSheet();render();break;
    default:coachAction(act,val);break;
  }
}
