'use strict';
const causes={shape:'모양 혼동',memory:'공식 망각',turn:'손동작 실수'};
const isCube=c=>/^[2-6]x[2-6]$/.test(c.parent.p);
const leftMode=c=>state.options.left&&isCube(c);
const useLeft=c=>leftMode(c)&&(!drill||drill.mode==='recall'||panel==='detail');
const moveText=moves=>moves.map(m=>m.label).join(' ');
function handText(c,source,mirror=useLeft(c)){
  if(!source)return '';
  const alg=expandedNotation(source);
  if(!mirror)return alg;
  const moves=readMoves(alg,Number(c.parent.p[0]),true);
  return moves?moveText(moves):alg;
}
function moveStats(c,alg){
  if(!alg)return {moves:0,rot:0};
  const parsed=isCube(c)?readMoves(alg,Number(c.parent.p[0])):null;
  const tokens=parsed?parsed.map(m=>m.label):alg.replaceAll('/',' / ').replace(/[()]/g,' ').trim().split(/\s+/);
  const rot=tokens.filter(t=>/^[xyz][2']?$/.test(t)).length;
  return {moves:tokens.length-rot,rot};
}
const validCount=x=>Number.isSafeInteger(x)&&x>=0&&x<=1e12?x:0;
function restoreCoach(v,data){
  v.bestRun=validCount(data.bestRun);
  v.cfopCount=validCount(data.cfopCount);
  for(const [id,item] of Object.entries(data.metrics||{})){
    if(!byId.has(id)||!item)continue;
    const m=metricBlank();
    for(const k of ['shape','memory','turn','last','ms','timed','solve','solves'])m[k]=validCount(item[k]);
    for(const [name,value] of Object.entries(item.records||{})){
      if(!/^[LR](-1|\d{1,4})$/.test(name)||!value)continue;
      const r=recordBlank();
      for(const k of ['tries','ok','ms','timed','solve','solves','best','bestRead'])r[k]=validCount(value[k]);
      if(Array.isArray(value.recent))r.recent=value.recent.slice(-8).filter(Array.isArray).map(row=>[validCount(row[0]),validCount(row[1]),validCount(row[2]),Number(row[3]===1)]);
      m.records[name]=r;
    }
    v.metrics[id]=m;
  }
  if(v.session){
    const x=data.session;
    if([10,30,50].includes(x.target)){
      v.session.target=x.target;v.session.runCount=Math.min(x.target-1,validCount(x.runCount));
    }
    if(Object.hasOwn(causes,x.reason))v.session.reason=x.reason;
    if(x.lab&&Array.isArray(x.lab)&&x.lab.length<=500&&x.lab.every(t=>typeof t==='string'&&/^[2-6]?[RUFLDBrufldbMESxyz]w?[23]?'?$/.test(t)))v.session.lab=x.lab;
  }
  if(Array.isArray(data.cfop))v.cfop=data.cfop.slice(-40).filter(x=>Array.isArray(x)&&x.length===4).map(row=>row.map(validCount));
}
const metricBlank=()=>({last:0,shape:0,memory:0,turn:0,ms:0,timed:0,solve:0,solves:0,records:{}});
const recordBlank=()=>({tries:0,ok:0,ms:0,timed:0,solve:0,solves:0,best:0,bestRead:0,recent:[]});
const recordKey=(c,index=chosen(c))=>(leftMode(c)?'L':'R')+index;
const recordOf=(c,index=chosen(c))=>state.metrics[c.id]?.records[recordKey(c,index)];
function logPerformance(c,ok,d,recognition=false){
  const m=state.metrics[c.id]??=metricBlank();
  m.last=today();
  if(!ok&&d.reason)m[d.reason]++;
  const read=d.ms&&!d.hint?d.ms:0,solve=ok&&!d.hint&&d.solve?d.solve:0;
  if(read){m.ms+=read;m.timed++}
  if(solve){m.solve+=solve;m.solves++}
  if(recognition)return;
  const r=m.records[recordKey(c)]??=recordBlank();
  r.tries++;if(ok&&!d.hint)r.ok++;
  if(read){r.ms+=read;r.timed++;r.bestRead=Math.min(r.bestRead||Infinity,read)}
  if(solve){r.solve+=solve;r.solves++;r.best=Math.min(r.best||Infinity,solve)}
  r.recent.push([today(),read,solve,Number(ok&&!d.hint)]);
  if(r.recent.length>8)r.recent.shift();
}
function mastery(c){
  const r=state.reviews[c.id],m=state.metrics[c.id];
  if(!r?.tries)return null;
  const accuracy=Math.max(0,(r.tries-r.wrong-r.helped)/r.tries);
  const gap=intervals[Math.max(0,r.stage-1)];
  const last=m?.last||Math.max(0,r.due-gap);
  const freshness=last?Math.max(0,1-Math.max(0,today()-last)/(gap*2)):0;
  let value=55*accuracy+15*freshness,weight=70;
  if(m?.timed){weight+=15;value+=15*Math.min(1,2000*m.timed/Math.max(1,m.ms))}
  if(m?.solves){weight+=15;value+=15*Math.min(1,5000*m.solves/Math.max(1,m.solve))}
  return Math.min(100,Math.round(value*100/weight));
}
function risk(c){
  const r=state.reviews[c.id];
  if(!r)return '';
  if(r.assisted)return '힌트 복습';
  if(incorrect(c))return '최근 오답';
  if(r.due&&r.due<today())return '망각 주의';
  if(due(c))return '오늘 복습';
  return '';
}
function weakReason(c){
  const m=state.metrics[c.id];
  if(m?.timed&&m.ms/m.timed>3000)return '인식 지연';
  if(m?.solves&&m.solve/m.solves>6000)return '실행 지연';
  return '';
}
function trainingScore(c){
  const r=state.reviews[c.id],m=state.metrics[c.id];
  const value=mastery(c);
  return (r?.assisted?300:0)+(incorrect(c)?180:0)+(due(c)?120+Math.min(40,today()-r.due):0)+
    (value===null?0:100-value)+(weakReason(c)?30:0)-(m?.last===today()&&!risk(c)?50:0);
}
function recommended(){
  const ranked=library.filter(c=>state.reviews[c.id]).map(c=>[c,trainingScore(c)])
    .filter(([,n])=>n>0).sort((a,b)=>b[1]-a[1]).map(([c])=>c);
  const fresh=current.cases.filter(c=>!state.reviews[c.id]);
  if(fresh.length){
    const offset=today()%fresh.length;
    ranked.push(...fresh.slice(offset),...fresh.slice(0,offset));
  }
  const list=[...new Set([...ranked,...current.cases])];
  return list.slice(0,Math.min(50,state.goal));
}
function analyticsBlock(){
  const list=recommended();
  const reasons=Object.keys(causes).map(k=>[k,Object.values(state.metrics).reduce((t,m)=>t+m[k],0)]);
  const sum=reasons.reduce((a,[,n])=>a+n,0);
  return `<section class="practice insights"><div class="row"><h2>오늘의 추천 훈련</h2>${btn('recommend','전체 보기','textlink')}</div>
    <p>복습 시기와 오답, 인식·실행 시간을 반영해요.</p>
    ${list.slice(0,3).map(weakRow).join('')}
    ${btn('runRecommended',list.length+'문제 훈련 시작','primary')}
    <h3>오답 원인</h3>${sum?reasons.map(([k,n])=>`<div class="reason-bar"><span>${causes[k]}</span><div><i style="width:${pct(n,sum)}%"></i></div>${n}회</div>`).join(''):'<p>틀린 문제의 원인을 선택하면 여기에 모여요.</p>'}
    <p>연속 정답 최고 ${state.bestRun}개 · CFOP 완료 ${state.cfopCount}회${state.cfop.length?' · 최근 '+seconds(state.cfop.at(-1)[1]):''}</p></section>
    <section class="practice calendar" id="calendar">${calendarView()}</section>`;
}
function weakRow(c){
  const score=mastery(c);
  return btn('detail',diagram(c)+`<span><strong>${txt(c.name)}</strong><small>${txt(c.parent.label)} · ${risk(c)||weakReason(c)||(score===null?'새 케이스':'숙련도 보강')}</small></span>${score===null?'—':score+'점'}${icon('right',15)}`,'result ranked','',c.id);
}
function recommendationSheet(){
  panel='recommend';
  const list=recommended();
  sheet('오늘의 추천 훈련',`<p>복습할 문제와 취약한 케이스를 먼저 담고, 남는 자리는 현재 세트로 채워요. 하루 목표에 맞춰 최대 50문제까지 추천해요.</p>${btn('runRecommended',list.length+'문제 시작','primary')}${list.map(weakRow).join('')}`);
}
let calendarDay=today();
function calendarView(){
  const date=new Date(calendarDay*86400000),y=date.getUTCFullYear(),m=date.getUTCMonth();
  const start=Date.UTC(y,m,1)/86400000,end=Date.UTC(y,m+1,1)/86400000;
  const d=state.days[calendarDay]||blankDay();
  let cells='<i></i>'.repeat((start+4)%7),active=0;
  for(let i=start;i<end;i++){
    const n=state.days[i]?.tries||0;
    if(n)active++;
    const level=n?Math.min(4,Math.ceil(n/state.goal*4)):0;
    cells+=btn('day',String(i-start+1),'level'+level+(i===calendarDay?' chosen':''),(m+1)+'월 '+(i-start+1)+'일 '+n+'문제',i,i>today()?'disabled':'');
  }
  return `<div class="row"><h2>학습 캘린더</h2>${btn('day','오늘','textlink','',today())}</div>
    <div class="row month">${pict('day','back','이전 달',start-1)}<strong>${y}년 ${m+1}월 · ${active}일 학습</strong>
    ${btn('day',icon('right',20),'ib','다음 달',end,end>today()?'disabled':'')}</div>
    <div class="month-grid">${[...'일월화수목금토'].map(x=>'<b>'+x+'</b>').join('')}${cells}</div>
    <p>${m+1}월 ${date.getUTCDate()}일 · ${d.tries}문제 · 정답 ${d.ok}개 · 새 암기 ${d.learned}개</p>
    <small>목표 달성률이 높을수록 색이 진해져요.</small>`;
}
function recordSheet(){
  panel='record';
  const c=subject,m=state.metrics[c.id]||metricBlank(),r=recordOf(c)||recordBlank();
  const score=mastery(c),avg=(total,n)=>n?seconds(total/n):'—';
  const table=r.recent.slice().reverse().map(([day,read,solve,ok])=>{
    const date=new Date(day*86400000);
    return `<tr><td>${date.getUTCMonth()+1}/${date.getUTCDate()}</td><td>${ok?'정답':'복습'}</td><td>${read?seconds(read):'—'}</td><td>${solve?seconds(solve):'—'}</td></tr>`;
  }).join('');
  sheet(txt(c.name)+' · 기록',`<div class="row"><h3>숙련도 ${score===null?'미측정':score+'점'}</h3><b class="risk">${risk(c)||weakReason(c)}</b></div>
    <p>정답률 55%, 복습 시기 15%, 인식 시간 15%, 실물 실행 시간 15%를 반영한 연습용 추정치예요. 인식 2초, 실행 5초를 기준으로 삼고 시간 기록이 없으면 나머지 비중을 조정해요.</p>
    <h3>${leftMode(c)?'왼손 · ':''}${chosen(c)===-1?'내 공식':'공식 '+(chosen(c)+1)} 기록</h3>
    <p>${r.tries}회 중 정답 ${r.ok}회 · 인식 평균 ${avg(r.ms,r.timed)}<br>실물 평균 ${avg(r.solve,r.solves)} · 실물 최고 ${r.best?seconds(r.best):'—'}</p>
    ${table?`<table class="log"><thead><tr><th>최근 기록</th><th>결과</th><th>인식</th><th>실물</th></tr></thead><tbody>${table}</tbody></table>`:'<p>공식 회상에서 채점하면 최근 8회 기록이 쌓여요.</p>'}
    <h3>케이스 오답 원인</h3><p>${Object.entries(causes).map(([k,t])=>t+' '+m[k]+'회').join(' · ')}</p>
    ${btn('returnDetail','돌아가기','primary')}`);
}

let pairChoice,sortShortest;
function algorithmComparison(fresh=false){
  panel='algCompare';
  const c=subject;
  const data=c.a.map(([alg,pos],i)=>({alg,pos,i,...moveStats(c,alg)}));
  if(state.custom[c.id])data.unshift({alg:state.custom[c.id],pos:'내 공식',i:-1,...moveStats(c,state.custom[c.id])});
  const shortest=data.reduce((a,b)=>a.moves<=b.moves?a:b);
  if(fresh){
    sortShortest=true;
    pairChoice=[chosen(c),shortest.i===chosen(c)?data.find(a=>a.i!==chosen(c))?.i:shortest.i];
  }
  if(sortShortest)data.sort((a,b)=>a.moves-b.moves||a.rot-b.rot);
  const name=row=>row.i===-1?'내 공식':'공식 '+(row.i+1);
  const tile=(index,k)=>{
    const row=data.find(a=>a.i===index),r=recordOf(c,index);
    if(!row)return '';
    return `<div><select aria-label="비교 공식 ${k+1}" data-slot="${k}">${data.map(a=>`<option value="${a.i}" ${a===row?'selected':''}>${name(a)} · ${a.moves}수</option>`).join('')}</select>
      <b>${row.moves}수 · 회전 ${row.rot}회</b><div class="algorithm">${highlight(handText(c,row.alg))}</div>
      <p>${r?.solves?'평균 '+seconds(r.solve/r.solves)+'<br>최고 '+seconds(r.best):'실물 기록 없음'}</p>
      ${btn('useAlg',chosen(c)===index?'대표 공식':'대표로 선택','secondary','',index,chosen(c)===index?'disabled':'')}</div>`;
  };
  sheet('공식 비교',`<p>반 바퀴와 여러 층을 함께 돌리는 동작은 각각 1수예요. 전체 회전은 따로 세요. 특수 퍼즐은 표기 단위로 셉니다.</p>
    <div class="row"><b>최소 ${shortest.moves}수 · ${name(shortest)}</b>${btn('shortest',sortShortest?'원래 순서':'최소 동작순','textlink')}</div>
    <div class="alg-duo">${pairChoice.map(tile).join('')}</div>
    ${btn('returnDetail','돌아가기','primary')}`);
  for(const el of document.querySelectorAll('[data-slot]'))el.onchange=()=>{
    const k=Number(el.dataset.slot),v=Number(el.value);
    if(pairChoice[1-k]===v)pairChoice[1-k]=pairChoice[k];
    pairChoice[k]=v;algorithmComparison();
  };
}
function causePicker(){
  const d=drill;
  return `<div class="cause-picker"><small>틀렸다면 이유를 선택하세요</small><div class="choices">${Object.entries(causes).map(([k,label])=>btn('reason',label,d.reason===k?'on':'','',k,`aria-pressed="${d.reason===k}"`)).join('')}</div></div>`;
}
function challengeSheet(){
  panel='challenge';
  sheet('연속 성공 도전',`<p>현재 고른 범위에서 목표를 달성할 때까지 반복해요. 오답이나 힌트 사용 시 연속 기록이 0으로 돌아가요.</p>
    <h3>최고 기록 ${state.bestRun}개</h3>
    <div class="choices challenge-options">${[10,30,50].map(n=>btn('runChallenge',n+'개 도전','', '',n)).join('')}</div>`);
}
function challengeMeter(){
  const d=drill;
  if(!d.target)return '';
  return `<div class="challenge-meter"><div><b>연속 성공 ${d.runCount} / ${d.target}</b><small>최고 ${state.bestRun}개</small></div><i><em style="width:${pct(d.runCount,d.target)}%"></em></i></div>`;
}
function advancedTraining(n,focus){
  return `<div class="specials">
    ${btn('recommend',icon('stats',17)+'추천 훈련','secondary')}
    ${btn('challenge',icon('check',17)+'연속 도전','secondary','','',n<(focus?2:1)?'disabled':'')}
    ${btn('cfop',icon('box',17)+'CFOP 연계','secondary')}
  </div>`;
}
function coachAction(act,val){
  switch(act){
    case 'reason':drill.reason=drill.reason===val?'':val;rememberSession();render();break;
    case 'record':recordSheet();break;
    case 'algCompare':algorithmComparison(true);break;
    case 'shortest':sortShortest=!sortShortest;algorithmComparison();break;
    case 'useAlg':state.picks[subject.id]=Number(val);save();algorithmComparison();render();break;
    case 'recommend':recommendationSheet();break;
    case 'runRecommended':launchSession(recommended(),true);break;
    case 'day':calendarDay=Number(val);$('#calendar').innerHTML=calendarView();break;
    case 'challenge':challengeSheet();break;
    case 'runChallenge':
      closeSheet();practiceStart(trainingList(),0,practiceMode);
      drill.target=Number(val);drill.runCount=0;rememberSession();render();window.scrollTo(0,0);break;
    case 'cfop':startCFOP();break;
    case 'tryCube':openLab(byId.get(val));break;
  }
}
