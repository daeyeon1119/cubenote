'use strict';
// Keep a short, silent sequence of timestamped images in memory. Analysis can
// read each frame directly even on devices that cannot seek a camera MP4.
const SolveCapture=(()=>{
  let active=null;
  const stopTracks=stream=>stream?.getTracks().forEach(track=>track.stop());
  const available=()=>!!navigator.mediaDevices?.getUserMedia&&typeof createImageBitmap==='function'&&typeof HTMLDialogElement==='function';
  function close(){
    const session=active;
    if(!session)return;
    active=null;
    if(session.previewFrame)cancelAnimationFrame(session.previewFrame);
    stopTracks(session.stream);
    if(session.request)session.cancel(session.request);
    session.preview.srcObject=null;
    session.dialog.close();session.dialog.remove();
  }
  window.addEventListener('pagehide',close);
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&active?.stream)active.finish()});
  async function open(ready,error,profile={}){
    if(active)return;
    const dialog=document.createElement('dialog');
    dialog.className='sa-live';
    dialog.innerHTML=`<h2>큐브 촬영</h2><p>큐브의 세 면을 가이드에 맞춰 보세요. 녹화한 장면은 분석 중에만 기기에 보관해요.</p>
      <div class="sa-stage"><video muted playsinline></video><canvas></canvas></div>
      <p role="status">카메라를 여는 중…</p><div class="sa-pair"><button class="secondary" type="button">취소</button>
      <button class="primary" type="button" disabled>녹화 시작</button></div>`;
    const preview=dialog.querySelector('video'),lines=dialog.querySelector('canvas');
    const status=dialog.querySelector('[role=status]'),[cancel,action]=dialog.querySelectorAll('button');
    const session=active={dialog,preview,finish:close};
    const fail=msg=>{if(active===session){close();error(msg)}};
    cancel.onclick=close;dialog.oncancel=close;
    dialog.onkeydown=e=>{if(e.key==='Escape')e.stopPropagation()};
    document.body.append(dialog);dialog.showModal();
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30,max:60}}});
      if(active!==session){stopTracks(stream);return}
      session.stream=stream;preview.muted=true;preview.srcObject=stream;await preview.play();
      if(active!==session)return;
      const w=preview.videoWidth,h=preview.videoHeight,scale=Math.min(1,576/Math.max(w,h));
      if(!w||!h)throw Error();
      const canvas=document.createElement('canvas');
      canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
      const ctx=canvas.getContext('2d',{alpha:false});
      lines.width=canvas.width;lines.height=canvas.height;
      lines.parentElement.style.setProperty('--aspect',w/h);
      const pts=SolveVision.initial(w,h),faces=[0,1,2],cells=SolveVision.grid(pts,faces);
      SolveVision.overlay(lines,pts,faces,[]);
      let lastColors=-Infinity;
      function readColors(now){
        if(active!==session)return;
        if(now-lastColors>180&&preview.readyState>=2){
          lastColors=now;
          ctx.drawImage(preview,0,0,canvas.width,canvas.height);
          const frame=ctx.getImageData(0,0,canvas.width,canvas.height);
          const result=SolveVision.sample(frame,cells,SolveVision.makeModel(profile,frame,cells));
          SolveVision.overlay(lines,pts,faces,[],result.sticker);
          const colors=new Set(result.sticker.filter(c=>c>=0));
          status.textContent=colors.size<3?'큐브 색이 잘 보이도록 가이드에 맞춰 주세요.':'색상 감지 '+result.n+'/27 · ?는 미판독 · 소리 없이 녹화';
        }
        session.previewFrame=requestAnimationFrame(readColors);
      }
      session.previewFrame=requestAnimationFrame(readColors);
      const frames=[];
      let start,pending=0,stopping=false,bytes=0,last=-Infinity,full=false;
      const useVideo=typeof preview.requestVideoFrameCallback==='function';
      const request=callback=>useVideo?preview.requestVideoFrameCallback(callback):requestAnimationFrame(callback);
      session.cancel=id=>useVideo?preview.cancelVideoFrameCallback(id):cancelAnimationFrame(id);
      function deliver(){
        if(active!==session||!stopping||pending)return;
        const good=frames.filter(f=>f.blob);
        if(good.length<3)return fail('녹화된 화면이 부족해요. 다시 촬영하거나 갤러리에서 영상을 선택하세요.');
        const clip={frames:good,width:canvas.width,height:canvas.height,duration:good.at(-1).t,full};
        close();ready(clip);
      }
      function finish(){
        if(stopping||active!==session)return;
        if(start===undefined)return close();
        stopping=true;action.disabled=true;
        status.textContent='촬영한 장면을 준비하고 있어요.';
        stopTracks(stream);deliver();
      }
      session.finish=finish;
      stream.getVideoTracks()[0].onended=finish;
      function record(now,meta){
        if(active!==session||stopping)return;
        if(bytes>=96*1024*1024||frames.length>=5400){full=true;return finish()}
        const ts=meta?.mediaTime??now/1000;
        if(ts-last>=.024&&pending<3){
          start??=ts;last=ts;
          const entry={t:Math.round((ts-start)*1000)/1000};
          try{
            ctx.drawImage(preview,0,0,canvas.width,canvas.height);
            frames.push(entry);pending++;
            canvas.toBlob(blob=>{
              pending--;if(active!==session)return;
              if(blob){entry.blob=blob;bytes+=blob.size}
              deliver();
            },'image/jpeg',.86);
          }catch{return fail('장면을 기록하지 못했어요. 기본 카메라로 촬영해 주세요.')}
          if(frames.length%4===1)status.textContent='● 녹화 중　'+entry.t.toFixed(1)+'초 · '+frames.length+'프레임';
        }
        session.request=request(record);
      }
      status.textContent='미리보기 전에 녹화를 시작하세요. 소리는 녹음하지 않아요.';
      action.disabled=false;
      action.onclick=()=>{
        cancelAnimationFrame(session.previewFrame);
        SolveVision.overlay(lines,pts,faces,[]);
        action.textContent='녹화 끝';action.onclick=finish;cancel.textContent='버리기';
        session.request=request(record);
      };
    }catch(e){fail(e.name==='NotAllowedError'?'카메라 권한을 확인하거나 기본 카메라를 사용하세요.':'앱 카메라를 열지 못했어요. 기본 카메라 또는 영상 불러오기를 이용하세요.')}
  }
  function framePlayer(clip){
    const view=document.createElement('canvas');
    const ctx=view.getContext('2d',{alpha:false});
    view.width=view.videoWidth=clip.width;view.height=view.videoHeight=clip.height;
    view.frames=clip.frames;view.duration=clip.duration;view.clip=clip;
    view.playbackRate=1;view.readyState=1;view.paused=true;
    let current=0,serial=0,prev=-1,raf=0;
    function indexAt(t){
      let lo=0,hi=clip.frames.length;
      while(lo+1<hi){
        const mid=(lo+hi)>>1;
        if(clip.frames[mid].t<=t)lo=mid;else hi=mid;
      }
      return lo;
    }
    view.seek=async value=>{
      const id=++serial,t=Math.min(clip.duration,Math.max(0,value)),i=indexAt(t);
      current=t;view.seeking=true;
      try{
        if(prev!==i){
          const bitmap=await createImageBitmap(clip.frames[i].blob);
          if(id===serial){ctx.drawImage(bitmap,0,0);prev=i}
          bitmap.close();
        }
        if(id!==serial)return;
        view.readyState=4;view.ontimeupdate?.();
        if(view.paused)view.onseeked?.();
      }finally{if(id===serial)view.seeking=false}
    };
    view.step=delta=>clip.frames[Math.max(0,Math.min(clip.frames.length-1,indexAt(current)+delta))].t;
    Object.defineProperty(view,'currentTime',{get:()=>current,set:t=>{view.seek(t).catch(()=>view.onerror?.())}});
    view.pause=()=>{cancelAnimationFrame(raf);view.paused=true;view.onpause?.()};
    view.play=async()=>{
      if(!view.paused)return;
      let last=performance.now();
      if(current>=clip.duration)await view.seek(0);
      view.paused=false;view.onplay?.();
      const tick=async now=>{
        if(view.paused)return;
        const t=current+Math.max(0,(now-last)/1000)*view.playbackRate;last=now;
        try{await view.seek(t)}catch{view.pause();view.onerror?.();return}
        if(t>=clip.duration)return view.pause();
        if(!view.paused)raf=requestAnimationFrame(tick);
      };
      raf=requestAnimationFrame(tick);
    };
    return view;
  }
  function duplicate(source,target){
    if(!source.clip){target.muted=true;target.src=source.src;return target}
    const copy=framePlayer(source.clip);copy.id=target.id;target.replaceWith(copy);return copy;
  }
  return {available,open,close,framePlayer,duplicate};
})();
