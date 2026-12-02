/* 프로젝트 식별자·저장 기록 순수 함수(6-A). 브라우저·IndexedDB 없이 시험할 수 있다. 화면 없음.
   - pid(프로젝트 식별자): 대표 샘플 곡 = `s:<곡 id>`, 올린 곡 = `u:<uuid>`(분석 때 한 번 발급, 저장 기록에 들어가 다시 열어도 같음).
   - 저장 기록(IndexedDB 'kv'): `proj:<pid>` = 프로젝트 하나(분석 결과 + 이름·만든/고친 시각·즐겨찾기), `last` = 가장 최근 저장의 사본(옛 판·#restore 호환, 지우지 않음).
   - `last` → `proj:` 이전: `last` 에 pid 표식이 없고 분석 기록으로 쓸 수 있으면 새 pid 로 `proj:` 를 만들고 `last` 에 같은 pid 를 찍는다(찍힌 `last` 는 다시 이전하지 않음 = 한 번만).
   - 저장 못 함: 용량 초과(QuotaExceededError)는 일반 실패와 따로 센다('quota'). 페이지는 그대로 동작한다. */
(function(root){
'use strict';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,SID=/^[A-Za-z0-9_-]{1,64}$/;
/* uuid v4. crypto.randomUUID → getRandomValues → Math.random 순으로 대체(옛 브라우저·비보안 맥락). cr/rnd 는 시험용 주입 */
function uuid(cr,rnd){
 cr=cr===undefined?(typeof crypto!=='undefined'?crypto:null):cr;
 try{if(cr&&typeof cr.randomUUID==='function'){const u=String(cr.randomUUID()).toLowerCase();if(UUID.test(u))return u}}catch(_){}
 const b=new Array(16);let ok=false;
 try{if(cr&&typeof cr.getRandomValues==='function'){const a=cr.getRandomValues(new Uint8Array(16));for(let i=0;i<16;i++)b[i]=a[i];ok=true}}catch(_){}
 if(!ok){const r=typeof rnd==='function'?rnd:Math.random;for(let i=0;i<16;i++)b[i]=Math.floor(r()*256)&255}
 b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;
 const h=b.map(x=>(x+256).toString(16).slice(1)).join('');
 return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20)}
const newPid=(cr,rnd)=>'u:'+uuid(cr,rnd);
const samplePid=id=>'s:'+String(id);
const isPid=s=>typeof s==='string'&&((s.startsWith('u:')&&UUID.test(s.slice(2)))||(s.startsWith('s:')&&SID.test(s.slice(2))));
const pidKind=s=>isPid(s)?s[0]:null; /* 's' 대표 샘플 · 'u' 올린 곡 · 없으면 null */
const projKey=pid=>'proj:'+pid;
const pidOfKey=k=>typeof k==='string'&&k.startsWith('proj:')&&isPid(k.slice(5))?k.slice(5):null;
/* 복원할 수 있는 분석 기록인지(복원 단추가 쓰던 검사와 같음) */
function validAnalysis(r){return !!r&&Array.isArray(r.notes)&&r.bpm>=40&&r.bpm<=220&&isFinite(r.off)&&r.duration>0&&!r.notes.some(n=>!Array.isArray(n)||n.length<4)}
/* 저장 기록 만들기: 분석 필드는 그대로, 위에 프로젝트 메타(pid·kind·title·created·at·fav)를 얹는다 */
function makeRec(analysis,o){o=o||{};const now=o.now==null?Date.now():o.now;
 return {...analysis,v:1,pid:o.pid,kind:'u',title:o.title==null?null:String(o.title),created:o.created>0?o.created:now,fav:!!o.fav,at:now}}
/* 옛 `last` → 첫 프로젝트 기록. 이전할 것이 없으면 null(이미 pid 표식이 있음·복원할 수 없는 기록). 받은 객체는 바꾸지 않는다. 모르는 필드도 그대로 보존 */
function fromLast(last,o){o=o||{};
 if(!validAnalysis(last)||last.pid!=null||!isPid(o.pid))return null;
 const now=o.now==null?Date.now():o.now,at=last.at>0?last.at:now;
 return {...last,v:1,pid:o.pid,kind:'u',title:last.title==null?null:String(last.title),created:last.created>0?last.created:at,fav:!!last.fav,at,migratedFrom:'last'}}
const stampLast=(last,pid)=>({...last,pid});
/* 목록용 가벼운 메타(무거운 분석 필드는 뺀다). 7-A 목록·정렬이 쓴다 */
function projMeta(r){if(!r)return null;const n=Array.isArray(r.notes)?r.notes.length:0,e=r.edits&&typeof r.edits==='object'?Object.keys(r.edits).length:0;
 return {pid:r.pid,kind:r.kind||pidKind(r.pid)||'u',name:String(r.name==null?'':r.name),title:r.title==null?null:String(r.title),created:+r.created||+r.at||0,at:+r.at||0,fav:!!r.fav,bpm:+r.bpm||0,style:r.style||null,notes:n,edits:e,vocal:Array.isArray(r.vocal)?r.vocal.length:0,duration:+r.duration||0}}
/* 최근 고친 순(같으면 만든 순서 최근 먼저, 그다음 pid). 받은 배열을 바꾸지 않는다. 메타든 기록이든 pid·at·created 만 본다 */
function sortRecent(list){return [...(list||[])].filter(x=>x&&x.pid).sort((a,b)=>(+b.at||0)-(+a.at||0)||(+b.created||0)-(+a.created||0)||(a.pid<b.pid?-1:a.pid>b.pid?1:0))}
/* 테이크가 지금 프로젝트의 것인지: pid 가 있으면 pid 끼리, 옛 테이크(pid 없음)는 곡 객체(sg)끼리 */
function sameProject(take,curPid,curSong){if(!take)return false;return take.pid!=null&&take.pid!==''?take.pid===curPid:take.sg===curSong}
/* 용량 초과 판정(브라우저마다 이름·코드가 다름) */
function isQuota(e){if(!e)return false;const n=String(e.name||''),m=String(e.message||'');return n==='QuotaExceededError'||n==='NS_ERROR_DOM_QUOTA_REACHED'||e.code===22||e.code===1014||/quota/i.test(m)&&/exceed|reach|full/i.test(m)}
/* 저장 상태 이름: 용량 초과는 'quota', 그 밖의 실패는 'error' */
const saveStateOf=e=>isQuota(e)?'quota':'error';
/* 저장 공간 읽기: navigator.storage.estimate() → {usage,quota,free,ratio}(바이트). 지원하지 않거나 실패·값 이상이면 null */
async function estimate(nav){
 try{const s=nav&&nav.storage;if(!s||typeof s.estimate!=='function')return null;const e=await s.estimate(),u=+e.usage,q=+e.quota;
  if(!(u>=0)||!(q>0))return null;return {usage:u,quota:q,free:Math.max(0,q-u),ratio:Math.min(1,u/q)}}catch(_){return null}}
const mb=b=>b>=1048576?(b/1048576).toFixed(b>=10485760?0:1)+' MB':Math.max(1,Math.round(b/1024))+' KB';
/* ---- 테이크 저장(6-C, 결정 5: 기본 꺼짐·사용자가 켰을 때만·이 기기에만) ----
   IndexedDB 'kv' 키 `take:<pid>:<n>` = 테이크 하나. pid 는 6-A 식별자(`s:<곡 id>` · `u:<uuid>`), n 은 그 프로젝트 안의 번호(1부터, 보이는 번호의 최댓값 + 1).
   값 = {v:1, pid, n, name(null 이면 기본 이름 「녹음 n」), created(ms), dur(초), startB, rate, tr, lead, lp:{on,a,b}, ext, type, size, audio(Blob; 못 넣는 브라우저는 ArrayBuffer)}.
   서버로 보내지 않는다. 메모리에만 있는 테이크는 MEM_MAX 개까지, 저장 테이크는 곡당 SAVE_MAX 개까지. */
const MEM_MAX=5,SAVE_MAX=20,NAME_MAX=40;
const takeKey=(pid,n)=>'take:'+pid+':'+n;
const takePrefix=pid=>'take:'+pid+':';
function parseTakeKey(k){if(typeof k!=='string'||!k.startsWith('take:'))return null;const r=k.slice(5),i=r.lastIndexOf(':');if(i<1)return null;const pid=r.slice(0,i),ns=r.slice(i+1),n=+ns;
 return isPid(pid)&&/^\d+$/.test(ns)&&Number.isInteger(n)&&n>=1?{pid,n}:null}
/* 이름: 앞뒤 공백 제거·연속 공백 하나로·제어 문자 없음·NAME_MAX 글자까지. 빈 값이면 null(= 기본 이름) */
function cleanName(s){if(s==null)return null;const t=String(s).replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim();return t?Array.from(t).slice(0,NAME_MAX).join(''):null}
const takeLabel=t=>cleanName(t&&t.name)||'녹음 '+(t&&(t.num||t.id)||'?');
const audioSize=a=>a?(+a.size||+a.byteLength||0):0;
/* 메모리 테이크 → 저장 기록. 오디오는 호출하는 쪽이 audio 로 넘긴다(Blob 또는 ArrayBuffer) */
function takeRecord(t,o){o=o||{};const pid=o.pid!=null?o.pid:t.pid,n=o.n!=null?o.n:t.num,sz=+(o.size!=null?o.size:t.size)||0;
 return {v:1,pid,n,name:cleanName(t.name),created:t.created>0?+t.created:Date.now(),dur:+t.dur||0,startB:+t.startB||0,rate:+t.rate||1,tr:+t.tr||0,lead:+t.lead||0,
  lp:{on:!!(t.lp&&t.lp.on),a:+(t.lp&&t.lp.a)||0,b:+(t.lp&&t.lp.b)||0},ext:String(t.ext||'webm'),type:String(t.type||(t.blob&&t.blob.type)||''),size:sz,audio:o.audio}}
/* 쓸 수 있는 기록인지(깨진 기록은 목록에 올리지 않는다) */
function validTakeRecord(r){return !!r&&typeof r==='object'&&isPid(r.pid)&&Number.isInteger(r.n)&&r.n>=1&&isFinite(r.dur)&&r.dur>=0&&isFinite(r.startB)&&isFinite(r.rate)&&r.rate>0&&audioSize(r.audio)>0}
/* 저장 기록 → 메모리 테이크 필드(blob 은 호출하는 쪽이 audio 로 만든다) */
function takeFromRecord(r){return {num:r.n,name:cleanName(r.name),created:+r.created||0,dur:+r.dur||0,startB:+r.startB||0,rate:+r.rate||1,tr:+r.tr||0,lead:+r.lead||0,
 lp:{on:!!(r.lp&&r.lp.on),a:+(r.lp&&r.lp.a)||0,b:+(r.lp&&r.lp.b)||0},ext:String(r.ext||'webm'),type:String(r.type||''),size:audioSize(r.audio)||+r.size||0,pid:r.pid,key:takeKey(r.pid,r.n),saved:true}}
/* 목록용 가벼운 메타(오디오 뺀 것) */
function takeMeta(r){if(!r)return null;return {key:takeKey(r.pid,r.n),pid:r.pid,n:r.n,name:cleanName(r.name),created:+r.created||0,dur:+r.dur||0,size:audioSize(r.audio)||+r.size||0}}
/* 새 번호: 지금 있는 번호들의 최댓값 + 1 (없으면 1) */
const nextNum=nums=>1+Math.max(0,...(nums||[]).filter(x=>Number.isInteger(x)&&x>=1));
const sumSize=list=>(list||[]).reduce((a,x)=>a+(+(x&&x.size)||0),0);
/* 녹음을 시작해도 되는지. unsaved = 메모리에만 있는 테이크 수(전체), saved = 지금 곡에 저장된 테이크 수, saveOn = 저장 켬.
   메모리에만 있는 것이 MEM_MAX 이상이면 'mem', 저장을 켠 채 이 곡 저장 테이크가 SAVE_MAX 이상이면 'saved'(녹음 시작 안 함, 지우기 안내. 자동으로 지우지 않는다) */
function canRecord(o){o=o||{};const u=+o.unsaved||0,s=+o.saved||0;if(u>=MEM_MAX)return {ok:false,why:'mem'};if(o.saveOn&&s>=SAVE_MAX)return {ok:false,why:'saved'};return {ok:true,why:null}}
/* 만든 시각 글: 「12월 2일 14:03」(올해가 아니면 연도도). now 는 시험용 */
function fmtStamp(ms,now){if(!(ms>0))return '';const d=new Date(ms),n=new Date(now==null?Date.now():now),p=x=>String(x).padStart(2,'0');
 return (d.getFullYear()!==n.getFullYear()?d.getFullYear()+'년 ':'')+(d.getMonth()+1)+'월 '+d.getDate()+'일 '+p(d.getHours())+':'+p(d.getMinutes())}
const api={MEM_MAX,SAVE_MAX,NAME_MAX,takeKey,takePrefix,parseTakeKey,cleanName,takeLabel,takeRecord,validTakeRecord,takeFromRecord,takeMeta,nextNum,sumSize,canRecord,fmtStamp,uuid,newPid,samplePid,isPid,pidKind,projKey,pidOfKey,validAnalysis,makeRec,fromLast,stampLast,projMeta,sortRecent,sameProject,isQuota,saveStateOf,estimate,mb};
if(typeof module==='object'&&module.exports)module.exports=api;else root.ProjStore=api;
})(typeof self!=='undefined'?self:this);
