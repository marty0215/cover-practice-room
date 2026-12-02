/* 화면 이동 순수 함수(DOM·오디오 없음): 탭 이름·공개 주소·옛 주소 별칭, 사이드바 11항목 표(4-C), 박 막대 칸, 테마 결정, 곡 모드 ±1 BPM.
   내부 탭 키는 옛 이름을 그대로 쓴다(시험·CSS 호환): practice=메트로놈, upload=곡, guide=코드, rec=녹음, sing=청음.
   화면에 보이는 이름과 공개 주소(#metro #song #chord #rec #ear)만 새 이름이다. */
(function(root){
'use strict';
const TABS=['practice','upload','guide','rec','sing'];
const LABEL={practice:'메트로놈',upload:'곡',guide:'코드',rec:'녹음',sing:'청음'};
const HASH={practice:'metro',upload:'song',guide:'chord',rec:'rec',sing:'ear'};
const SONG_SUBS=['pick','upload','analysis'];
const EAR_SUBS=['today','quiz','dict','sight','pitch','stat']; // index.html 의 SUBS 와 같아야 한다(unit.mjs 가 비교)
/* 6-C: 녹음 탭 하위 화면. 'vocal' 은 기본(주소 #rec), 'takes' 는 녹음 라이브러리(#rec/takes). index.html 의 REC_SUBS 와 같아야 한다(unit.mjs 가 비교) */
const REC_SUBS=['vocal','takes'];
const NEW={metro:'practice',song:'upload',chord:'guide',rec:'rec',ear:'sing'};
/* 5-B: 하단 탭에 없는 화면(탭 단추 5개와 별개). 반주 스튜디오 #band = 내부 화면 키 'band'. 열면 반주가 켜진다(acc). 768 미만은 index.html 이 메트로놈 + 반주 시트로 보낸다 */
const VIEWS=['band'];
/* 옛 주소 → [탭, 하위, 새 주소, 반주 켜기]. #vocal·#tuner 는 사이드바 이름(보컬 스튜디오·튜너)의 별칭이며 화면이 생길 때까지 #rec 로 간다 */
const OLD={practice:['practice',null,'metro',true],score:['upload','analysis','song/analysis',false],guide:['guide',null,'chord',false],sing:['sing',null,'ear',false],upload:['upload','upload','song/upload',false],vocal:['rec',null,'rec',false],tuner:['rec',null,'rec',false]};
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
  if(tab==='rec'){if(rest===1)return {tab,sub:null,canon:'rec',alias:false};
   if(rest===2&&b==='takes')return {tab,sub:'takes',canon:'rec/takes',alias:false};
   return {tab,sub:null,canon:'rec',alias:true}} // rec/vocal·알 수 없는 하위는 rec 로 정규화
  if(rest===1)return {tab,sub:null,canon:a,alias:false};
  return {tab,sub:null,canon:a,alias:true}}
 if(a==='band')return rest===1?{tab:'band',sub:null,canon:'band',alias:false,acc:true}:{tab:'band',sub:null,canon:'band',alias:true,acc:true};
 return null}
function hashOf(tab,sub){if(tab==='band')return 'band';const h=HASH[tab]||'metro';return sub&&((tab==='upload'&&SONG_SUBS.includes(sub))||(tab==='sing'&&EAR_SUBS.includes(sub))||(tab==='rec'&&sub==='takes'))?h+'/'+sub:h}
/* 박 막대 칸: acc 는 TempoMap.accOf 결과(2=마디 첫 박, 1=묶음 첫 박, 0=그 밖). beat<0 이면 모두 꺼짐 */
function beatCells(nb,acc,beat){const out=[];for(let i=0;i<nb;i++){const v=acc&&acc[i];out.push({k:v===2?'a2':v===1?'a1':'n',on:i===beat})}return out}
/* 테마(결정 1 B): 기본은 다크이고 기기 설정은 따르지 않는다. 다크에서 누르면 저장할 값 'light', 라이트에서 누르면 null(저장을 지우고 기본 다크로). sys 는 받아도 쓰지 않는다 */
function nextTheme(cur){return {set:cur==='light'?null:'light'}}
/* 곡 모드 ±1 BPM: 화면에 보이는 BPM(소수 한 자리)에 d 를 더한 값에 가장 가까운 속도 %. 반올림해도 같으면 pct+d, 25~110 으로 자른다 */
function bpmStepPct(base,pct,d,o){const mn=(o&&o.min)||25,mx=(o&&o.max)||110,r1=x=>Math.round(x*10)/10;
 let np=Math.round(100*(r1(base*pct/100)+d)/base);if(np===pct)np=pct+d;return Math.max(mn,Math.min(mx,np))}
/* 사이드바(768px 이상) 11항목: 표시 순서 = 이 배열 순서(P4 2절). tab 이 있으면 그 탭 단추(#tabb-<tab>)가 항목이고, 없으면 #nv-<id>.
   go = 누르면 가는 지금 있는 화면(공개 주소). 없는 화면은 그 단계까지 가까운 진짜 화면으로 보낸다: 홈·내 프로젝트 → 곡 고르기, 녹음 라이브러리 → #rec/takes(6-C 부터, 그 전에는 녹음).
   hidden = 아직 없는 화면이라 숨김(튜너). popover = 화면 이동 없이 팝오버(설정). 휴대폰(<768)은 탭 5개만 쓰고 나머지는 숨김 */
const SIDE=[
 {id:'home',label:'홈',icon:'house',go:'song/pick'},
 {id:'projects',label:'내 프로젝트',icon:'folder',go:'song/pick'},
 {id:'score',label:'악보 스튜디오',icon:'music',tab:'upload',go:'song/analysis'},
 {id:'guitar',label:'기타 연습',icon:'guitar',tab:'guide',go:'chord'},
 {id:'band',label:'반주 스튜디오',icon:'sliders-horizontal',go:'band'},
 {id:'vocal',label:'보컬 스튜디오',icon:'mic-vocal',tab:'rec',go:'rec'},
 {id:'vault',label:'녹음 라이브러리',icon:'list-music',go:'rec/takes'},
 {id:'metro',label:'메트로놈',icon:'metronome',tab:'practice',go:'metro'},
 {id:'tuner',label:'튜너',icon:'gauge',go:'rec',hidden:true},
 {id:'ear',label:'청음',icon:'ear',tab:'sing',go:'ear'},
 {id:'settings',label:'설정',icon:'settings',popover:true}];
/* 「준비 중」 항목 id(P4 5절). 여기 있으면 aria-disabled·툴팁 「아직 없는 기능입니다」, 눌러도 아무 일 없음. 기능이 생기면 지운다. 지금은 상단 바의 되돌리기·다시 실행(튜너는 숨김) */
const SOON=['undo','redo'];
/* 상단 프로젝트 바(4-E)의 「준비 중」 후보 항목. SOON 에 id 가 있으면 aria-disabled·툴팁 「아직 없는 기능입니다」이고 눌러도 아무 일 없다(전역 되돌리기는 7-B 에서). 기능이 생기면 SOON 에서 지운다 */
const BAR=[{id:'undo',label:'되돌리기'},{id:'redo',label:'다시 실행'}];
/* 지금 화면에 맞는 사이드바 항목 id(aria-current). 곡 탭은 분석 보기면 악보 스튜디오, 그 밖(곡 고르기·올리기)은 홈 */
function sideCurrent(tab,sub){return tab==='band'?'band':tab==='practice'?'metro':tab==='upload'?(sub==='analysis'?'score':'home'):tab==='guide'?'guitar':tab==='rec'?(sub==='takes'?'vault':'vocal'):tab==='sing'?'ear':null}
/* 사이드바 펼침/접힘: 넓지 않으면(<768) 쓰지 않으니 'full'. 1280 이상은 저장값(pr-sb, 기본 펼침). 1280 미만은 아이콘 모드가 기본이고 tmp(사용자가 펼친 동안)만 겹쳐 뜬다 */
function sbMode(o){const w=!!(o&&o.wide),xl=!!(o&&o.xl),pref=o&&o.pref,tmp=!!(o&&o.tmp);if(!w)return 'full';return xl?(pref==='mini'?'mini':'full'):(tmp?'full':'mini')}
const api={TABS,VIEWS,LABEL,HASH,SONG_SUBS,EAR_SUBS,REC_SUBS,SIDE,BAR,SOON,resolve,hashOf,beatCells,nextTheme,bpmStepPct,sideCurrent,sbMode};
if(typeof module==='object'&&module.exports)module.exports=api;else root.Nav=api;
})(typeof window!=='undefined'?window:globalThis);
