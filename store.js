/* 상태 어댑터·변경 알림(4-D). 엔진을 다시 쓰지 않는다: 기존 전역(song·S·rec·MT·ACC·입력칸)을 읽어 한 객체로 돌려줄 뿐이다.
   - App.state()        지금 상태의 읽기 전용 스냅숏(아래 모양). 호출할 때마다 새로 읽는다. 재생 위치(bar·beat·sec)도 여기서 읽는다(재생 중 알림은 없음).
   - App.emit(kind)     상태가 바뀌었다고 알린다. 같은 마이크로태스크 안의 여러 emit 은 한 번으로 묶여 구독자에게 kind 배열 하나로 간다.
   - App.on(fn)         구독. fn(kinds) 는 묶음마다 한 번 불린다. 해제 함수를 돌려준다. 구독자는 emit 하지 않는다(되먹임 금지).
   - App.cmd.*          기존 함수를 부르기만 하는 얇은 명령(상단 바·하단 플레이어가 쓴다).
   입력칸이 상태 저장소다(#tempo·#master·#loopOn·#click·#countIn·#transpose·#recOn). 이벤트 없이 값을 바꾸는 경로가 많아서
   (단계 연습·단축키 L/M·녹음 권한 실패 되돌림) 바꾸는 곳마다 App.emit 을 직접 부른다.
   `recArmed` = 녹음 대기(마이크 열림, !!rec.st) ≠ `recording` = 실제 녹음 중(!!rec.mr). 둘은 다른 상태다.
   전역은 호출 시점에 자유 식별자로 읽는다(고전 스크립트의 let/const 는 스크립트끼리 공유). 없으면 기본값. */
(function(root){
'use strict';
const g=(f,d)=>{try{const v=f();return v===undefined?d:v}catch(_){return d}};
const subs=new Set();let pending=null,queued=false;
const later=typeof queueMicrotask==='function'?queueMicrotask:f=>Promise.resolve().then(f);
function flush(){queued=false;const kinds=pending?[...pending]:[];pending=null;if(!kinds.length)return;
 for(const fn of [...subs])try{fn(kinds)}catch(e){try{console.error('App.on 구독자 오류',e)}catch(_){}}}
function emit(kind){(pending||(pending=new Set())).add(String(kind||'change'));if(!queued){queued=true;later(flush)}}
function on(fn){if(typeof fn!=='function')return()=>{};subs.add(fn);return()=>{subs.delete(fn)}}
/* 상태 모양: 모든 값은 숫자·문자열·불리언(스냅숏 복사본). bar·beat 는 1부터, sec 는 곡 시간(속도와 무관, 1마디 1박 = 0초)
   speed = 속도 %, bpmNow = 실제 BPM(원곡 BPM × 속도), volume = 0..100
   save = 'idle'|'saving'|'saved'|'error'|'quota'(용량 부족으로 저장 못 함), pid = 프로젝트 식별자(대표 샘플 `s:<곡 id>`·올린 곡 `u:<uuid>`, 6-A) */
function state(){
 const b=Math.max(0,g(()=>nowBeat(),0)),bpm=g(()=>song.bpm,0),sp=g(()=>Math.round(rate()*100),100);
 return {
  songId:g(()=>song.id,''),title:g(()=>song.short||song.title,''),
  key:g(()=>tn(KEY),''),keyPc:g(()=>KEY,0),bpm,bpmNow:Math.round(bpm*sp)/100,meter:'4/4',bars:g(()=>BARS,0),
  playing:g(()=>!!S.playing,false),metroOn:g(()=>!!MT.on,false),accOn:g(()=>!!ACC.on,false),
  bar:Math.floor(b/4+1e-6)+1,beat:Math.floor(b-Math.floor(b/4+1e-6)*4+1e-6)+1,sec:g(()=>b*spb0(),0),
  loopOn:g(()=>!!el('loopOn').checked,false),loopA:g(()=>Math.round(S.a/4)+1,1),loopB:g(()=>Math.round(S.b/4),0),
  speed:sp,transpose:g(()=>+transpose||0,0),
  recArmed:g(()=>!!rec.st,false),recording:g(()=>!!rec.mr,false),
  volume:g(()=>+el('master').value,0),click:g(()=>!!el('click').checked,false),countIn:g(()=>!!el('countIn').checked,false),
  save:api.saveState,pid:g(()=>curPid(),'')}}
/* 얇은 명령: 기존 함수를 부르기만 한다. 위치는 마디 번호 1부터. 메트로놈 화면에서 play/stop/toggle 은 메트로놈을 켜고 끈다(Space 와 같음) */
const cmd={
 toggle(){tpToggle()},
 play(){if(!g(()=>metroMode()?MT.on:S.playing,false))tpToggle()},
 stop(){if(g(()=>metroMode()?MT.on:S.playing,false))tpToggle()},
 seekBar(n){const m=g(()=>BARS,1);seekTo((Math.max(1,Math.min(m,Math.round(+n)||1))-1)*4)},
 prevBar(){const c=Math.floor(nowBeat()/4+1e-6);seekTo(Math.max(0,c-1)*4)},
 nextBar(){const c=Math.floor(nowBeat()/4+1e-6);seekTo(Math.min(BARS-1,c+1)*4)},
 setVolume(v){const m=el('master');m.value=Math.max(+m.min,Math.min(+m.max,Math.round(+v)));m.oninput()},
 setTempo(pct){setTempo(pct)},
 toggleLoop(){toggleLoop()},
 toggleClick(){toggleClick()},
 recToggle(){const r=el('recOn');r.checked=!r.checked;r.onchange()}};
const api={state,emit,on,cmd,saveState:'idle'};
if(typeof module==='object'&&module.exports)module.exports=api;else root.App=api;
})(typeof self!=='undefined'?self:this);
