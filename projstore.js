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
const api={uuid,newPid,samplePid,isPid,pidKind,projKey,pidOfKey,validAnalysis,makeRec,fromLast,stampLast,projMeta,sortRecent,sameProject,isQuota,saveStateOf,estimate,mb};
if(typeof module==='object'&&module.exports)module.exports=api;else root.ProjStore=api;
})(typeof self!=='undefined'?self:this);
