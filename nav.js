/* 화면 이동 순수 함수(DOM·오디오 없음): 탭 이름·공개 주소·옛 주소 별칭, 박 막대 칸, 테마 결정, 곡 모드 ±1 BPM.
   내부 탭 키는 옛 이름을 그대로 쓴다(시험·CSS 호환): practice=메트로놈, upload=곡, guide=코드, rec=녹음, sing=청음.
   화면에 보이는 이름과 공개 주소(#metro #song #chord #rec #ear)만 새 이름이다. */
(function(root){
'use strict';
const TABS=['practice','upload','guide','rec','sing'];
const LABEL={practice:'메트로놈',upload:'곡',guide:'코드',rec:'녹음',sing:'청음'};
const HASH={practice:'metro',upload:'song',guide:'chord',rec:'rec',sing:'ear'};
const SONG_SUBS=['pick','upload','analysis'];
const EAR_SUBS=['today','quiz','dict','sight','pitch','stat']; // index.html 의 SUBS 와 같아야 한다(unit.mjs 가 비교)
const NEW={metro:'practice',song:'upload',chord:'guide',rec:'rec',ear:'sing'};
/* 옛 주소 → [탭, 하위, 새 주소, 반주 켜기] */
const OLD={practice:['practice',null,'metro',true],score:['upload','analysis','song/analysis',false],guide:['guide',null,'chord',false],sing:['sing',null,'ear',false],upload:['upload','upload','song/upload',false]};
function resolve(hash,o){
 const first=!!(o&&o.first);
 let h=String(hash==null?'':hash).trim().replace(/^#+/,'').toLowerCase().replace(/\/+$/,'');
 if(h==='')return first?{tab:'practice',sub:null,canon:null,alias:false}:null;
 if(h==='plans')return {tab:null,sub:null,canon:null,alias:false,special:'plans'};
 const [a,b]=h.split('/'),rest=h.split('/').length;
 if(OLD[a]&&rest===1){const [tab,sub,canon,acc]=OLD[a];const r={tab,sub,canon,alias:true};if(acc)r.acc=true;return r}
 if(NEW[a]){const tab=NEW[a];
  if(tab==='upload'){if(rest===1)return {tab,sub:null,canon:'song',alias:false};
   if(rest===2&&SONG_SUBS.includes(b))return {tab,sub:b,canon:'song/'+b,alias:false};
   return {tab,sub:null,canon:'song',alias:true}} // 알 수 없는 하위(song/zzz)는 song 으로 정규화
  if(tab==='sing'){if(rest===1)return {tab,sub:null,canon:'ear',alias:false};
   if(rest===2&&EAR_SUBS.includes(b))return {tab,sub:b,canon:'ear/'+b,alias:false};
   return {tab,sub:null,canon:'ear',alias:true}}
  if(rest===1)return {tab,sub:null,canon:a,alias:false};
  return {tab,sub:null,canon:a,alias:true}}
 return null}
function hashOf(tab,sub){const h=HASH[tab]||'metro';return sub&&((tab==='upload'&&SONG_SUBS.includes(sub))||(tab==='sing'&&EAR_SUBS.includes(sub)))?h+'/'+sub:h}
/* 박 막대 칸: acc 는 TempoMap.accOf 결과(2=마디 첫 박, 1=묶음 첫 박, 0=그 밖). beat<0 이면 모두 꺼짐 */
function beatCells(nb,acc,beat){const out=[];for(let i=0;i<nb;i++){const v=acc&&acc[i];out.push({k:v===2?'a2':v===1?'a1':'n',on:i===beat})}return out}
/* 테마(결정 1 B): 기본은 다크이고 기기 설정은 따르지 않는다. 다크에서 누르면 저장할 값 'light', 라이트에서 누르면 null(저장을 지우고 기본 다크로). sys 는 받아도 쓰지 않는다 */
function nextTheme(cur){return {set:cur==='light'?null:'light'}}
/* 곡 모드 ±1 BPM: 화면에 보이는 BPM(소수 한 자리)에 d 를 더한 값에 가장 가까운 속도 %. 반올림해도 같으면 pct+d, 25~110 으로 자른다 */
function bpmStepPct(base,pct,d,o){const mn=(o&&o.min)||25,mx=(o&&o.max)||110,r1=x=>Math.round(x*10)/10;
 let np=Math.round(100*(r1(base*pct/100)+d)/base);if(np===pct)np=pct+d;return Math.max(mn,Math.min(mx,np))}
const api={TABS,LABEL,HASH,SONG_SUBS,EAR_SUBS,resolve,hashOf,beatCells,nextTheme,bpmStepPct};
if(typeof module==='object'&&module.exports)module.exports=api;else root.Nav=api;
})(typeof window!=='undefined'?window:globalThis);
