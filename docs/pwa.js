'use strict';
// A private fragment unlocks the study library. Neither it nor progress belongs in a request.
let LIB, dataRows, drawings;
const vaultKey='cubenote-unlock-v1';
const mainNode=document.querySelector('#main');
const launchKey=location.hash.slice(1);
history.replaceState(null,'',location.pathname);
let installer;
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installer=event});
function installed(){
  return matchMedia('(display-mode: standalone)').matches||navigator.standalone;
}
async function installApp(){
  if(installed())return toast('이미 홈 화면에서 실행 중이에요.');
  if(installer){
    const prompt=installer;installer=null;
    try{await prompt.prompt();await prompt.userChoice;return}catch{}
  }
  panel='install';
  sheet('홈 화면에 설치','<h3>안드로이드 Chrome</h3><p>오른쪽 위의 ⋮ 메뉴에서 <b>홈 화면에 추가 → 설치</b>를 누르세요. 카메라나 메신저 안에서 열었다면 먼저 Chrome으로 열어 주세요.</p><h3>아이폰 Safari</h3><p>공유 버튼을 누르고 홈 화면에 추가를 선택하세요.</p><p>브라우저가 달라지면 개인 QR로 다시 열어야 할 수 있어요.</p>');
}
async function refreshApp(){
  if(!navigator.onLine)return toast('인터넷에 연결한 뒤 다시 시도해 주세요.');
  try{
    const test=await fetch('./manifest.webmanifest?check='+Date.now(),{cache:'no-store'});
    if(!test.ok)throw Error();
    const record=await navigator.serviceWorker?.getRegistration();
    await record?.update();
    location.reload();
  }catch{toast('업데이트를 확인할 수 없어요. 잠시 뒤 다시 시도해 주세요.')}
}
function locked(message){
  mainNode.innerHTML='<section class="practice unlock"><img src="cube.svg" width="182" alt=""><h2>개인 큐브노트</h2><p id="explain"></p><form><input aria-label="개인 설치 링크" type="password" placeholder="개인 설치 링크 붙여넣기" autocomplete="off" required><button class="primary" type="submit">공식 열기</button></form></section>';
  document.querySelector('#explain').textContent=message;
  mainNode.querySelector('form').onsubmit=e=>{
    e.preventDefault();
    const input=mainNode.querySelector('input').value.trim().split('#').pop();
    unlock(input);
  };
}
async function unlock(key){
  if(!/^[a-zA-Z0-9_-]{43}$/.test(key||''))return locked('처음 한 번은 설치용 QR 코드를 스캔하거나 개인 링크로 열어 주세요.');
  mainNode.innerHTML='<div class="empty" role="status"><h3>큐브노트를 여는 중…</h3><p id="loadmsg">기기에 저장된 자료를 확인하고 있어요.</p></div>';
  try{
    const token=atob(key.replaceAll('-','+').replaceAll('_','/')+'=');
    const aes=await crypto.subtle.importKey('raw',Uint8Array.from(token,c=>c.charCodeAt(0)),'AES-GCM',false,['decrypt']);
    const metadata=await fetch('./library.json',{cache:'no-cache'}).then(r=>r.json());
    if(!/^library-[0-9a-f]{20}\.bin$/.test(metadata.file))throw Error();
    const url=new URL(metadata.file,location.href).href;
    let cache=null;
    try{cache=await caches.open('cubenote-encrypted-v1')}catch{}
    const stored=await cache?.match(url);
    if(!stored)document.querySelector('#loadmsg').textContent='첫 실행에만 공식과 그림을 내려받습니다. 약 8MB가 필요해요.';
    const payload=await (stored||await fetch(url)).arrayBuffer();
    let clear;
    try{
      clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:payload.slice(0,12)},aes,payload.slice(12));
    }catch{
      return locked('개인 링크를 확인해 주세요. 설치 QR을 다시 스캔해도 됩니다.');
    }
    if(!stored&&cache){
      try{await cache.put(url,new Response(payload))}catch{cache=null}
    }
    const bytes=new Blob([clear]).stream().pipeThrough(new DecompressionStream('gzip'));
    const pack=await new Response(bytes).json();
    LIB=pack.catalog;dataRows=pack.rows;drawings=pack.images;
    try{localStorage.setItem(vaultKey,key)}catch{}
    const script=document.createElement('script');
    script.src='app.js';
    script.onerror=()=>locked('앱을 읽지 못했어요. 인터넷에 연결한 뒤 다시 열어 주세요.');
    document.head.appendChild(script);
  }catch{
    locked('공식 자료를 불러오지 못했어요. 인터넷 연결을 확인한 뒤 최신 Chrome에서 다시 열어 주세요.');
  }
}
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).catch(()=>{});
let remembered;
try{remembered=localStorage.getItem(vaultKey)}catch{}
unlock(launchKey||remembered);
