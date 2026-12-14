'use strict';
const $ = s=>document.querySelector(s);
const main = $('#main');
const txt = (s='')=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const fmt = n=>n.toLocaleString('ko-KR');
const symbols = {
  camera:'<path d="M3 7h4l2-3h6l2 3h4v13H3Z"/><circle cx="12" cy="13" r="4"/>',
  folder:'<path d="M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  stats:'<path d="M3 3v18h18M8 16v-5m5 5V5m5 11V8"/>',
  eye:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff:'<path d="M3 3l18 18M9.5 5.3A10 10 0 0 1 12 5c6.5 0 10 7 10 7a19 19 0 0 1-3.2 4.1M6 7a18 18 0 0 0-4 5s3.5 7 10 7a10 10 0 0 0 5-1.3M10 10a3 3 0 0 0 4 4"/>',
  search:'<circle cx="10.8" cy="10.8" r="7.5"/><path d="m16.4 16.4 4.6 4.6"/>',
  settings:'<path d="m9.5 3 .5-1h4l.7 2.5 1.9 1.1 2.5-.6 2 3.6-1.8 1.9v3l1.8 1.9-2 3.6-2.5-.6-1.9 1.1L14 22h-4l-.7-2.5-1.9-1.1-2.5.6-2-3.6 1.8-1.9v-3L2.9 8.6l2-3.6 2.5.6 1.9-1.1Z"/><circle cx="12" cy="12" r="3.6"/>',
  book:'<path d="M12 6C9 4 6 3.5 2 4.5v15c4-1 7-.5 10 1.3 3-1.8 6-2.3 10-1.3v-15C18 3.5 15 4 12 6Zm0 0v14"/>',
  train:'<rect x="6" y="7" width="13" height="14" rx="2.5" transform="rotate(12 12 14)"/><path d="M3 16 1.8 6q-.3-2.5 2-2.8l9-1.2q2-.2 2.4 2.2M10 14l1.5 2 4-3.5"/>',
  bookmark:'<path d="M5 5q0-2 2-2h10q2 0 2 2v16l-7-4.5L5 21Z"/>',
  check:'<path d="m4 12 5 5 11-11"/>',
  right:'<path d="m9 5 7 7-7 7"/>',down:'<path d="m5 9 7 7 7-7"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  filter:'<path d="M3 7h4m4 0h10M3 17h10m4 0h4"/><circle cx="9" cy="7" r="2.4"/><circle cx="15" cy="17" r="2.4"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/>',
  copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 4V3H5Q3 3 3 5v10h1"/>',
  save:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  load:'<path d="M12 15V3m-5 5 5-5 5 5M4 16v4h16v-4"/>',
  play:'<path fill="currentColor" d="M6 4v16l14-8z"/>',
  back:'<path d="m14 5-7 7 7 7"/>',
  redo:'<path d="M3 4v6h6M4 9a8.5 8.5 0 1 1 .8 8"/>',
  box:'<path d="m12 2 9 5v10l-9 5-9-5V7ZM3 7l9 5 9-5M12 12v10"/>'
};
const icon=(k,size=20)=>`<svg class="icon" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${symbols[k]}</svg>`;
const btn=(act,body,cls='',label='',val='',extra='')=>`<button class="${cls}" data-act="${act}" data-val="${txt(val)}" ${label?'aria-label="'+txt(label)+'"':''} ${extra}>${body}</button>`;
const pict=(act,k,label,val='',cls='')=>btn(act,icon(k,22),'ib '+cls,label,val);
const puzzleNames = {'3x3':'3×3 큐브','2x2':'2×2 큐브','4x4':'4×4 큐브','5x5':'5×5 큐브','6x6':'6×6 큐브',SQ1:'스퀘어-1',Megaminx:'메가밍크스',Pyraminx:'피라밍크스',Skewb:'스큐브'};
const short = {AdvancedF2L:'Advanced F2L',EO4A:'EO 4a',AntiPLL:'Anti PLL',OrtegaOLL:'Ortega OLL',OrtegaPBL:'Ortega PBL',OLLParity:'OLL Parity',PLLParity:'PLL Parity','6x6L2E':'L2E','6x6L2C':'L2C',SQ1CS:'Cube Shape',SQ1Parity:'SQ1 Parity',SarahsAdvanced:'Sarah’s Advanced'};
const descriptions = {
  F2L:'1·2층 동시에 맞추기',AdvancedF2L:'고급 1·2층 맞추기',OLL:'윗면 방향 맞추기',PLL:'마지막 층 위치 맞추기',
  COLL:'윗층 코너 맞추기',WV:'윈터 베리에이션',CMLL:'마지막 층 코너 맞추기',SBLS:'두 번째 블록의 마지막 슬롯',EO4A:'엣지 방향 맞추기',
  AntiPLL:'안티 PLL',SV:'서머 베리에이션',ELL:'마지막 층 엣지 맞추기',CLS:'마지막 슬롯 코너',FRUF:"F <R,U> F'",
  '1LLL':'마지막 층 한 번에 맞추기',OLLCP:'윗면과 코너 위치 맞추기',VLS:'마지막 슬롯과 윗면 맞추기',ZBLL:'엣지 정렬 후 마지막 층',
  OrtegaOLL:'윗면 맞추기',OrtegaPBL:'두 층의 위치 맞추기',CLL:'마지막 층 맞추기',EG1:'아랫면 인접 교환',EG2:'아랫면 대각 교환',
  OLLParity:'엣지 방향 교정',PLLParity:'위치 교정',L2E:'마지막 엣지 두 개',L2C:'마지막 센터 두 개',
  CS:'큐브 모양 만들기',CO:'코너 방향 맞추기',EO:'엣지 방향 맞추기',CP:'코너 위치 맞추기',EP:'엣지 위치 맞추기',
  L3E:'마지막 엣지 세 개',L4E:'마지막 엣지 네 개'
};
// Retain the previous Korean names as search aliases only.
const groupAliases = {
  'Dot Case':'점 모양','Square Shapes':'사각형','Lightning Shapes':'번개 모양','Fish Shapes':'물고기 모양','Knight Move Shapes':'나이트 모양',
  'All Corners Oriented':'코너 정렬','Awkward Shapes':'특수 모양','Line Shapes':'일자 모양','Free Pairs':'기본 페어','Disconnected Pairs':'분리된 페어','Connected Pairs':'붙은 페어',
  'Corner In Slot':'코너가 슬롯에 있음','Edge In Slot':'엣지가 슬롯에 있음','Pieces In Slot':'두 조각이 슬롯에 있음','Adj Swap':'인접 교환','Opp Swap':'대각 교환',
  'Last Layer':'마지막 층'
};
const searchAlias=g=>groupAliases[g]||g.replace(/ Shapes$/,' 모양');
const formulaNotes = {Standard:'표준 공식',Inverse:'세팅 역순으로 계산'};
const sets=LIB.sets, bySet=new Map(), byId=new Map(), library=[];
for (const set of sets) {
  const base=set.id.replace(/^(Megaminx|SQ1|6x6)/,'');
  set.label=short[set.id]||base;
  set.desc=descriptions[base]||'';
  bySet.set(set.id,set);
  set.cases=set.outline.map(([id,algCount])=>{
    const c={id,algCount,parent:set};
    byId.set(id,c); library.push(c);return c;
  });
  delete set.outline;
}
function fillSet(index,rows){
  const s=sets[index];
  rows.forEach((row,i)=>{
    const c=s.cases[i];
    if(c.id!==row.id||c.algCount!==row.a.length)throw Error('자료 불일치');
    Object.assign(c,row);
    c.name=c.n.replace(/^(OLL|F2L) (\d)$/,'$1 0$2');
  });
  s.ready=true;
}
function ensureSet(s){
  if(!s.ready){
    const index=sets.indexOf(s);
    fillSet(index,dataRows[index]);
    dataRows[index]=null;
  }
  return Promise.resolve();
}
const key='cubenote-v1';
function defaults(){return {...studyDefaults(),solves:[],v:1,set:'OLL',done:{},saved:{},picks:{},size:1,dark:false,hide:false}}
function parseState(data) {
  if(data?.v!==1 || !data.done || !data.saved || !data.picks) throw Error();
  const v=defaults();
  for(const k of ['done','saved','picks'])for(const [id,x] of Object.entries(data[k])){
    if(!byId.has(id))continue;
    if(k==='picks'){if(Number.isInteger(x)&&x>=0&&x<byId.get(id).algCount)v.picks[id]=x}
    else if(x===true)v[k][id]=true;
  }
  if(bySet.has(data.set))v.set=data.set;
  if([0,1,2].includes(data.size))v.size=data.size;
  v.dark=data.dark===true;
  v.hide=data.hide===true;
  restoreStudy(v,data);
  SolveUI.restore(v,data);
  return v;
}
let state=defaults();
try{const data=localStorage.getItem(key);if(data) state=parseState(JSON.parse(data))}catch{}
let current=bySet.get(state.set), tab='home', filter='all', group='', sub='', limit=18;
let panel='', parentPanel='', subject, sheetPuzzle, drill, drillPool='miss', q='', qLimit=40;
let timer;
function toast(msg){
  clearTimeout(timer);
  $('#toast').textContent=msg; $('#toast').classList.add('show');
  timer=setTimeout(()=>$('#toast').classList.remove('show'),2000);
}
function save(){try{localStorage.setItem(key,JSON.stringify(state))}catch{toast('저장 공간을 확인해 주세요. 기록을 저장하지 못했어요.')}}
function theme(){
  document.documentElement.classList.toggle('dark',state.dark);
  document.documentElement.style.setProperty('--alg', [15,17,20][state.size]+'px');
  if(window.CubeAndroid)CubeAndroid.theme(state.dark);
}
const complete=c=>!!state.done[c.id];
const saved=c=>!!state.saved[c.id];
const chosen=c=>state.picks[c.id]??0;
const progress=set=>set.cases.reduce((n,c)=>n+Number(complete(c)),0);
const pct=(n,t)=>Math.floor(100*n/t);
const inks={y:'#ffda38',b:'#387cf5',g:'#22c78c',r:'#f14748',o:'#ff8b28',w:'#ffffff',x:'#a2acbb',d:'#40485c',k:'#1a2231'};
function diagram(c){
  const flip=useLeft(c)?' style="transform:scaleX(-1)"':'';
  const pic=c.pic;
  if(pic.startsWith('cases/'))return `<img class="diagram"${flip} alt="${txt(c.name)} 모양" src="${drawings[pic]}">`;
  const n=Number(pic[0]),u=72/n;
  let content='';
  const box=(x,y,w,h,i)=>{
    const col=flip?({r:'o',o:'r'})[pic[i]]||pic[i]:pic[i];
    const side=i>n*n;
    if(side && col==='x')return;
    const gap=side?1.35:1.1;
    content+=`<rect x="${x+gap}" y="${y+gap}" width="${w-2*gap}" height="${h-2*gap}" rx="${Math.min(u/8,side?2.35:3.6)}" fill="${inks[col]}" />`;
  };
  content+='<rect x="12.7" y="12.7" width="74.6" height="74.6" fill="#242d40" rx="5.7"/>';
  for(let x=0;x<n;x++)for(let y=0;y<n;y++)box(14+x*u,14+y*u,u,u,1+x*n+y);
  for(let i=0;i<n;i++){
    const pos=14+u*i,j=1+n*n+i*4;
    box(pos,0,u,11,j); box(pos,89,u,11,j+1);box(0,pos,11,u,j+2);box(89,pos,11,u,j+3);
  }
  return `<svg class="diagram" viewBox="0 0 100 100" role="img" aria-label="${txt(c.name)} 모양"><g ${flip?'transform="translate(100 0) scale(-1 1)"':''}>${content}</g></svg>`;
}
function formula(c){
  const base=mainAlg(c);
  return base?highlight(handText(c,base)):'<small>이미 완성된 모양</small>';
}
const savedBtn=c=>btn('star',icon('bookmark',21),'ib star '+(saved(c)?'filled':''),c.name+(saved(c)?' 북마크 해제':' 북마크'),c.id,`aria-pressed="${saved(c)}"`);
const checkBtn=c=>btn('done',`<span class="checkbox">${icon('check',15)}</span>암기 완료`,'done '+(complete(c)?'yes':''),c.name+' 암기 완료',c.id,`role="checkbox" aria-checked="${complete(c)}"`);
const label=c=>c.g||c.sub;
// The preference is global. Each answer is opened only for this view.
function answer(c,content,details=false){
  if(!state.hide)return content;
  const title=details?'공식 '+(c.a.length+Number(!!state.custom[c.id]))+'개 보기':'공식 보기';
  return `<details class="answer ${details?'all-answers':''}">
    <summary aria-label="${txt(c.name)} 공식 펼치기 또는 접기">
      <span>${icon('eye',17)}${title}</span><span>${icon('eyeOff',17)}다시 숨기기</span>
    </summary>${content}</details>`;
}
function card(c,context=false){
  const tag =context?puzzleNames[c.parent.p]+' · '+c.parent.label:label(c);
  const number=c.a.length+Number(!!state.custom[c.id]);
  const count=number?'공식 '+number+'개':'상세 보기';
  return `<article class="card ${complete(c)?'known':''}" data-case="${txt(c.id)}">
    <div class="cardmain"><div class="figure">${diagram(c)}</div>
    <div class="desc"><div class="casehead"><h3>${txt(c.name)}</h3>${tag?`<span class="tag">${txt(tag)}</span>`:''}</div>
    ${answer(c,`<div class="algorithm">${formula(c)}</div>`)}</div></div>${savedBtn(c)}
    <div class="cardfoot">${checkBtn(c)}${btn('detail',count+icon('right',15),'detail',c.name+' 상세 보기',c.id)}</div>
  </article>`;
}
const spark=(x,y,w)=>`<path d="M0 -10 Q1 -1 9 0 Q1 1 0 10 Q-1 1 -9 0 Q-1 -1 0 -10" fill="white" transform="translate(${x} ${y}) scale(${w})"/>`;
function cover(){
  const done=progress(current),total=current.cases.length;
  const percent=pct(done,total);
  return `<section class="hero">
    <div class="hero-art" aria-hidden="true"><svg viewBox="0 0 420 225" fill="none">
    <ellipse cx="213" cy="115" rx="183" ry="52" transform="rotate(-17 213 115)" stroke="white" stroke-width="1.4" stroke-opacity=".7" stroke-dasharray="5 7"/>
    ${spark(79,78,1.3)}${spark(329,137,.8)}${spark(323,39,1.2)}
    <circle cx="51" cy="168" r="4" fill="#86acff"/><circle cx="350" cy="66" r="5" fill="#6597ff"/></svg><img alt="" src="cube.svg"></div>
    <div class="hero-info">${btn('puzzle',puzzleNames[current.p]+icon('down',15),'puzzle','퍼즐 선택 · '+puzzleNames[current.p])}
    <div class="title"><h1 class="${current.label.length>8?'long':''}">${txt(current.label)}</h1><span>${txt(current.desc)}</span></div>
    <div class="progress" aria-label="암기 진행률 ${percent}%"><div><span>암기 <strong>${fmt(done)}</strong> / ${fmt(total)}</span><b>${percent}%</b></div>
    <div class="track"><i style="width:${percent}%"></i></div></div></div></section>`;
}
function setRow(){
  const popular = ['F2L','OLL','PLL','COLL','ZBLL','CMLL','WV'];
  const rank=id=>{let i=popular.indexOf(id);return i<0?100:i};
  const list=sets.filter(s=>s.p===current.p).sort((a,b)=>rank(a.id)-rank(b.id));
  return `<div class="setrow"><div class="scroller">${list.map(s=>btn('set',txt(s.label),'pill '+(s===current?'active':''),'',s.id)).join('')}</div>
  ${btn('puzzle',icon('grid',17)+'전체 세트','allsets')}</div>`;
}
function baseCases(){
  if(tab==='saved')return library.filter(saved);
  return current.cases.filter(c=>(!group||group===c.g)&&(!sub||c.sub===sub));
}
function filters(base){
  const done=base.filter(complete).length;
  const choices=[['all','전체',base.length],['miss','미암기',base.length-done],['done','암기 완료',done]];
  const types=current.cases.some(c=>c.sub||c.g);
  return `<div class="filters"><div>${choices.map(([v,label,n])=>btn('filter',label+(filter===v?' <b>'+fmt(n)+'</b>':''),filter===v?'active':'','',v)).join('')}</div>
  <div class="filter-actions">
    ${btn('hide',icon(state.hide?'eye':'eyeOff',17)+(state.hide?'공식 표시':'공식 숨기기'),'hide-mode '+(state.hide?'on':''),'공식 숨기기','',`aria-pressed="${state.hide}"`)}
    ${tab==='home'&&types?btn('type',icon('filter',17)+'<span>유형</span>','type '+(group||sub?'on':''),'유형 필터'):''}
  </div></div>
  ${tab==='home'&&(group||sub)?btn('clearType',txt([sub,group].filter(Boolean).join(' · '))+icon('close',17),'remove'):''}`;
}
function empty(title,desc,k='book'){
  return `<div class="empty">${icon(k,36)}<h3>${title}</h3><p>${desc}</p></div>`;
}
function render(){
  $('nav').innerHTML=[['home','book','공식 모음'],['train','train','암기 연습'],['saved','bookmark','북마크'],['stats','stats','학습 통계'],['solve','camera','솔빙 분석']].map(([v,k,t])=>btn('tab',icon(k,21)+t,tab===v?'active':'','',v)).join('');
  $('#actions').innerHTML=(installed()?'':btn('install',icon('save',16)+'설치','install','홈 화면에 설치'))+pict('search','search','공식 검색')+pict('settings','settings','설정');
  const oldScroll=$('.scroller')?.scrollLeft||0;
  const list=baseCases();
  let body='';
  if(tab==='home')body=cover()+setRow();
  else if(tab==='train')body=practiceView();
  else if(tab==='stats')body=statsView();
  else if(tab==='solve')body=SolveUI.section();
  else body='<h1 class="pageTitle">북마크</h1>';
  if(tab==='home'||tab==='saved'){
    const filtered=list.filter(c=>filter==='all'||complete(c)===(filter==='done'));
    body+=filters(list);
    if(!filtered.length){
      if(tab==='saved'&&!list.length)body+=empty('북마크가 비어 있어요','케이스 오른쪽 위의 북마크를 눌러 모아 두세요.','bookmark');
      else if(filter==='miss'&&list.length)body+=empty('모두 외웠어요!','암기 연습에서 기억을 확인해 보세요.','check');
      else body+=empty('해당하는 케이스가 없어요','필터를 바꾸거나 외운 케이스를 체크해 보세요.');
    }else body+=`<div class="cards">${filtered.slice(0,limit).map(c=>card(c,tab==='saved')).join('')}</div>`+more(filtered.length,limit);
  }
  main.innerHTML=body;
  if(tab==='solve')SolveUI.mount();
  bindQuiz();
  const scroller=$('.scroller');
  if(scroller){
    scroller.scrollLeft=oldScroll;
    const active=scroller.querySelector('.active');
    const left=active.offsetLeft-scroller.scrollLeft;
    if(left<0||left+active.offsetWidth>scroller.clientWidth)scroller.scrollLeft=active.offsetLeft-(scroller.clientWidth-active.offsetWidth)/2;
  }
}
function more(total,shown,act='more'){
  return total>shown?btn(act,`더 보기 · ${fmt(shown)} / ${fmt(total)} ${icon('down',16)}`,'more'):'';
}
function setupDetails(c,turn=0,open=false){
  if(!c.s)return '';
  const setup=handText(c,c.s+(turn?' '+auf[turn]:''));
  return `<details class="setup" ${open?'open':''}><summary>세팅 공식 ${icon('down',17)}</summary><div class="algorithm">${txt(setup)}</div></details>`;
}
let previousFocus, previousScroll=0;
function sheet(title,body,big=false){
  if(!$('.sheet'))previousFocus=document.activeElement;
  $('#layers').innerHTML=`<div class="veil"><section class="sheet ${big?'wide':''}" role="dialog" aria-modal="true" aria-labelledby="sheetTitle">
  <div class="sheetbar"><h2 id="sheetTitle">${title}</h2>${pict('close','close','닫기')}</div>
  <div class="sheetbody">${body}</div></section></div>`;
  document.body.classList.add('locked');
  $('header').inert=main.inert=true;
  $('.sheetbar button').focus({preventScroll:true});
}
function closeSheet(){
  if(panel==='lab'&&leaveLab())return;
  if(panel==='record'||panel==='algCompare'){detailView();return}
  if(parentPanel==='recommend'){parentPanel='';recommendationSheet();return}
  if(panel==='folderEdit'||panel==='folderDelete'){folderSheet();return}
  if(panel==='player'&&playerFromDetail){detailView();if($('.all-answers'))$('.all-answers').open=true;return}
  if(panel==='edit'||panel==='compare'){detailView();return}
  if(parentPanel==='notebook'){parentPanel='';notebook();return}
  if(parentPanel==='search'){
    parentPanel=''; showSearch(false); $('.sheetbody').scrollTop=previousScroll;return;
  }
  $('#layers').innerHTML='';document.body.classList.remove('locked');
  $('header').inert=main.inert=false;
  previousFocus?.focus({preventScroll:true});panel='';
}
function setSheet(){
  panel='puzzle';
  const list=sets.filter(s=>s.p===sheetPuzzle);
  sheet('퍼즐과 공식 세트',`<div class="choices">${[...new Set(sets.map(s=>s.p))].map(k=>btn('choosePuzzle',puzzleNames[k],sheetPuzzle===k?'on':'','',k)).join('')}</div>
  <div class="setlist">${list.map(s=>btn('set',`<span><strong>${txt(s.label)}</strong><small>${txt(s.desc||s.title)}</small></span><span>${fmt(progress(s))} / ${fmt(s.cases.length)} ${icon('right',16)}</span>`,s===current?'on':'','',s.id)).join('')}</div>`);
}
function typeSheet(){
  panel='type';
  const unique=arr=>[...new Set(arr.filter(Boolean))];
  const sections=unique(current.cases.map(c=>c.sub));
  const types=unique(current.cases.filter(c=>!sub||c.sub===sub).map(c=>c.g));
  const options=(items,act,selected)=>`<div class="choices">${['',...items].map(x=>btn(act,txt(x||'전체'),selected===x?'on':'','',x)).join('')}</div>`;
  sheet('유형 필터', (sections.length?'<h3>세부 세트</h3>'+options(sections,'sub',sub):'')+(types.length?'<h3>모양</h3>'+options(types,'group',group):'')+
  btn('close',fmt(baseCases().length)+'개 케이스 보기','primary'));
}
function detailView(){
  const c=subject;
  panel='detail';
  const heading=[puzzleNames[c.parent.p],c.parent.label,c.sub,c.g].filter(Boolean).map(txt).join(' · ');
  const list=c.a.map(([alg,pos],i)=>[alg,pos,i]);
  if(state.custom[c.id])list.unshift([state.custom[c.id],'내 공식',-1]);
  const algs=list.map(([alg,pos,i])=>`<div class="option ${i===chosen(c)?'selected':''}">${btn('pick',`<small>${txt(formulaNotes[pos]||pos||'공식 '+(i+1))} ${i===chosen(c)?' · 대표 공식 '+icon('check',14):''}</small><span class="algorithm">${highlight(handText(c,alg))}</span>`,'pick','',i,`aria-pressed="${i===chosen(c)}"`)}${pict('copy','copy',(i===-1?'내 공식':'공식 '+(i+1))+' 복사',i)}</div>`).join('');
  sheet(txt(c.name),`<div class="preview"><p>${useLeft(c)?'왼손 미러 · ':''}${heading}</p>${diagram(c)}
    <div class="row">${checkBtn(c)}${savedBtn(c)}</div></div>
    ${caseExtras(c)}
    ${setupDetails(c)}
    ${algs?answer(c,`${state.notes[c.id]?'<p class="my-note">'+txt(state.notes[c.id])+'</p>':''}${canPlay(c)?playButton(c):''}<div class="row compare-head"><h3>공식 ${list.length}개</h3>${list.length>1?btn('algCompare','공식 비교 · 최소 동작순','textlink'):''}</div><p>공식을 누르면 목록과 연습에 사용할 대표 공식으로 저장돼요.</p>${algs}`,true):answer(c,(state.notes[c.id]?'<p class="my-note">'+txt(state.notes[c.id])+'</p>':'')+'<p>이미 정사각형이므로 회전할 필요가 없어요.</p>')}`);
}
const norm=t=>t.toLowerCase().replace(/[\s×·_-]/g,'').replace(/(\D)0(\d)/g,'$1$2').replace(/[′’]/g,"'");
function results(){
  const key=norm(q);
  const matches=[];
  if(key){
    const partial=[],other=[];
    for(const c of library){
      const code=norm(c.n);
      if(code===key||norm(c.parent.label+c.n)===key)matches.push(c);
      else if(norm([c.parent.p,c.parent.label,c.n,c.sub,c.g,searchAlias(c.g),puzzleNames[c.parent.p],c.parent.desc].join(' ')).includes(key))partial.push(c);
      else if(norm((state.custom[c.id]||'')+' '+(state.notes[c.id]||'')).includes(key)||c.a.some(([a])=>norm(a).includes(key)))other.push(c);
    }
    matches.push(...partial,...other);
  }
  $('#results').innerHTML=!key?empty('모든 퍼즐에서 검색해요','OLL 21, PLL Aa, Lightning Shapes 또는 회전 기호를 입력하세요.','search'):
    matches.length?`<p>검색 결과 ${fmt(matches.length)}개</p>${matches.slice(0,qLimit).map(c=>btn('detail',diagram(c)+`<span><strong>${txt(c.name)}</strong><small>${puzzleNames[c.parent.p]} · ${txt(c.parent.label)} ${complete(c)?' · 암기 완료':''}</small></span>`+icon('right',18),'result','',c.id)).join('')}${more(matches.length,qLimit,'moreResults')}`:
    empty('검색 결과가 없어요','케이스 이름이나 공식 일부를 입력해 보세요.','search');
}
function showSearch(focus=true){
  panel='search';
  sheet('공식 검색',`<div class="query">${icon('search')}<input id="q" type="search" value="${txt(q)}" aria-label="이름 또는 공식 입력" placeholder="케이스 이름, 유형, 공식" autocomplete="off" maxlength="150"></div><div id="results"></div>`);
  $('#q').oninput=e=>{q=e.target.value;qLimit=40;results()};
  results();if(focus)$('#q').focus();
}
function settings(){
  panel='settings';
  const n=Object.keys(state.done).length;
  sheet('설정',`<h3>공식 글자 크기</h3>
    <div class="choices">${['작게','기본','크게'].map((v,i)=>btn('size',v,i===state.size?'on':'','',i)).join('')}</div>
    <div class="example algorithm">R U R' U' F2 R U2 R'</div>
    ${btn('dark',`다크 모드<span class="switch ${state.dark?'on':''}"></span>`,'setting','','',`role="switch" aria-checked="${state.dark}"`)}
    ${switchRow('left','왼손잡이 모드')}
    <p>2×2~6×6 공식과 세팅을 좌우 반전해요. 케이스 이름을 맞히는 퀴즈는 원래 방향을 사용해요. 내 공식은 원래 방향으로 입력하세요.</p>
    ${switchRow('triggers','자주 쓰는 동작 묶음에 색 넣기')}
    <h3>복습 일정</h3>
    <p>처음 외우면 하루 뒤에 복습해요. 복습일에 맞히면 다음 간격이 3일, 7일, 14일, 30일로 늘어나요. 같은 날 여러 번 맞혀도 단계는 한 번만 올라가요.</p>
    <p>틀린 문제는 오답 노트에 들어가요. 다시 맞히면 다음 날부터 복습해요.</p>
    <p>힌트로 푼 문제는 오늘 복습 목록 앞에 남아요. 힌트 없이 맞히면 암기 단계가 올라가요. 이름 퀴즈와 양면 연습은 정답률에 포함되며 암기 체크를 바꾸지 않아요.</p>
    <h3>내 학습 기록</h3>
    <p>암기 완료 ${fmt(n)}개 · 북마크 ${fmt(Object.keys(state.saved).length)}개</p>
    <p>기록은 이 기기에 저장돼요. 앱을 삭제하거나 기기를 바꾸기 전에 백업하세요.</p>
    <div class="row">${btn('export',icon('save',18)+'백업 저장','secondary big')}${btn('import',icon('load',18)+'불러오기','secondary big')}</div>
    <div class="notice"><h3>큐브노트 1.4.2</h3>
    <div class="row">${btn('update',icon('redo',16)+'업데이트 확인','secondary')}${installed()?'':btn('install','홈 화면에 설치','secondary')}</div>
    <p>퍼즐 9종 · 세트 ${sets.length}개 · 케이스 ${fmt(library.length)}개<br>원본 공식 ${fmt(LIB.originalCount)}개 · ${LIB.date} 기준</p>
    <p>SpeedCubeDB의 Gil Zussman과 커뮤니티 기여자가 만든 자료를 사용한 개인 학습용 비공식 앱입니다. 원본과 실시간으로 동기화되지 않습니다.</p>
    <p>www.speedcubedb.com<br>github.com/JackPeng-Coder/speedcubedb-export</p>
    <p>1LLL 4 63은 세팅의 역순으로 보충했습니다. Square / Square는 이미 완성된 모양입니다.</p>
    <p>Pretendard Variable · SIL Open Font License 1.1</p></div>`);
}
function exportFile(){
  const serialized=JSON.stringify(state);
  if(window.CubeAndroid)return CubeAndroid.backup(serialized);
  const a=document.createElement('a');
  a.download='CubeNote.json';a.href=URL.createObjectURL(new Blob([serialized],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
let pending;
window.importFile=raw=>{
  try{
    pending=parseState(JSON.parse(raw));
    panel='confirm';
    sheet('백업 불러오기',`<p>현재 기록과 설정을 백업 파일로 교체합니다.</p><p>암기 완료 ${fmt(Object.keys(pending.done).length)}개 · 북마크 ${fmt(Object.keys(pending.saved).length)}개</p><div class="row">${btn('settings','취소','secondary big')}${btn('confirm','교체하기','primary')}</div>`);
  }catch{toast('큐브노트 백업 파일을 확인해 주세요.')}
};
$('#upload').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';
  if(!file)return;
  if(file.size>8388608)return toast('파일이 너무 큽니다.');
  try{window.importFile(await file.text())}catch{toast('파일을 읽을 수 없어요.')}
};
async function copy(alg){
  try{
    if(window.CubeAndroid)CubeAndroid.copy(alg);
    else if(navigator.clipboard)await navigator.clipboard.writeText(alg);
    else{
      const t=document.createElement('textarea');
      ($('.sheet')||document.body).append(t);t.value=alg;t.select();const ok=document.execCommand('copy');t.remove();if(!ok)throw Error();
    }
    toast('공식을 복사했어요.');
  }catch{toast('복사하지 못했어요. 공식을 길게 눌러 보세요.')}
}
function resetFilters(){group=sub='';limit=18;filter='all'}
function go(to){
  if(tab==='solve')SolveUI.leave();
  if(drill)rememberSession();
  tab=to;drill=null;resetFilters();render();window.scrollTo(0,0);
}
function flip(field,id){
  if(state[field][id])delete state[field][id];else state[field][id]=true;
  save();
}
function refreshStatus(field,id){
  if(field==='done'){markProgress(byId.get(id),!complete(byId.get(id)));save()}
  else flip(field,id);
  const c=byId.get(id);
  if(panel==='detail'){
    $('.study-note').outerHTML=progressNote(c);
    const b=field==='done'?$('.preview .done'):$('.preview .star');
    b.outerHTML=field==='done'?checkBtn(c):savedBtn(c);
  }
  if((field==='done'&&filter!=='all')||(field==='saved'&&tab==='saved')||tab==='train'||tab==='stats')return render();
  const a=document.querySelector('article[data-case="'+id+'"]');
  if(a)a.outerHTML=card(c,tab==='saved');
  if(field==='done'&&tab==='home')$('.hero').outerHTML=cover();
}
let waiting=false;
async function action(act,val){
  if(waiting)return;
  let needed=[];
  if(['search','folders','resume','recommend','runRecommended'].includes(act)||(act==='tab'&&val==='stats'))needed=sets;
  if(act==='mode'&&val==='sides')needed=[bySet.get('PLL')];
  if(act==='cfop'||(act==='tab'&&val==='solve'))needed=['F2L','OLL','PLL'].map(id=>bySet.get(id));
  if(['start','runChallenge'].includes(act)&&practiceMode==='identify'&&current.cases.length<4)needed=sets.filter(s=>s.p===current.p);
  if(act==='tab'&&val==='saved')needed=sets.filter(s=>s.cases.some(saved));
  if(act==='set')needed=[bySet.get(val)];
  if(act==='confirm')needed=[bySet.get(pending.set)];
  if(needed.some(s=>!s.ready)){
    waiting=true;
    document.body.setAttribute('aria-busy','true');
    try{await Promise.all(needed.map(ensureSet))}
    catch{toast('공식 자료를 읽지 못했어요. 다시 시도해 주세요.');return}
    finally{waiting=false;document.body.removeAttribute('aria-busy')}
  }
  switch(act){
    case 'install':await installApp();break;
    case 'update':await refreshApp();break;
    case 'home':go('home');break;
    case 'tab':if(tab!==val)go(val);else window.scrollTo(0,0);break;
    case 'done':case 'star':refreshStatus(act==='done'?'done':'saved',val);break;
    case 'puzzle':sheetPuzzle=current.p;setSheet();break;
    case 'choosePuzzle':sheetPuzzle=val;setSheet();break;
    case 'set':
      folderIndex=-1;
      if(practiceMode==='sides'&&val!=='PLL')practiceMode='recall';
      if(panel)closeSheet();current=bySet.get(val);state.set=val;save();go(tab);break;
    case 'type':typeSheet();break;
    case 'sub':sub=val;group='';limit=18;filter='all';render();typeSheet();break;
    case 'group':group=val;limit=18;filter='all';render();closeSheet();break;
    case 'clearType':resetFilters();render();break;
    case 'hide':state.hide=!state.hide;save();render();break;
    case 'filter':filter=val;limit=18;render();break;
    case 'more':limit+=48;render();break;
    case 'moreResults':qLimit+=40;results();break;
    case 'detail':
      if(panel==='recommend')parentPanel='recommend';
      if(panel==='notebook')parentPanel='notebook';
      if(panel==='search'){parentPanel='search';previousScroll=$('.sheetbody').scrollTop}
      subject=byId.get(val);detailView();break;
    case 'close':closeSheet();break;
    case 'pick':{
      state.picks[subject.id]=Number(val); save();
      const y=$('.sheetbody').scrollTop;
      const setupOpen=$('.sheetbody .setup')?.open;
      detailView();
      if($('.all-answers'))$('.all-answers').open=true;
      if(setupOpen)$('.sheetbody .setup').open=true;
      $('.sheetbody').scrollTop=y;render();toast('대표 공식으로 저장했어요.');break;
    }
    case 'copy':await copy(handText(subject,val==='-1'?state.custom[subject.id]:subject.a[val][0]));break;
    case 'settings':settings();break;
    case 'size':state.size=Number(val);save();theme();settings();break;
    case 'dark':state.dark=!state.dark;save();theme();settings();break;
    case 'search':q='';qLimit=40;showSearch();break;
    case 'pool':drillPool=val;render();if(val==='select')selectCases();break;
    case 'start':practiceStart(trainingList(),state.length,practiceMode,drillPool==='due'&&!activeFolder());render();window.scrollTo(0,0);break;
    case 'show':reveal();break;
    case 'grade':advanceQuestion(val==='yes');break;
    case 'end':state.session=null;save();drill=null;render();window.scrollTo(0,0);break;
    case 'export':exportFile();break;
    case 'import':if(window.CubeAndroid)CubeAndroid.restore();else $('#upload').click();break;
    case 'confirm':SolveUI.forget();drill=null;folderIndex=-1;practiceMode='recall';state=pending;pending=null;save();current=bySet.get(state.set);theme();closeSheet();go('home');toast('학습 기록을 불러왔어요.');break;
    default:studyAction(act,val);break;
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button[data-act]');
  if(e.target.closest('summary'))return;
  if(b)action(b.dataset.act,b.dataset.val);
  else if(e.target.classList.contains('veil'))closeSheet();
  else if(e.target.closest('article')&&!window.getSelection().toString())action('detail',e.target.closest('article').dataset.case);
});
window.back=()=>{
  if(panel)closeSheet();
  else if(drill)pausePractice();
  else if(tab!=='home')go('home');
  else if(filter!=='all'||group||sub){resetFilters();render()}
  else return false;
  return true;
};
window.toast=toast;
document.addEventListener('keydown',e=>{if(e.key==='Escape')window.back()});
theme();
ensureSet(current).then(render).catch(()=>{main.textContent='공식 자료를 읽지 못했어요. 앱을 다시 열어 주세요.'});
