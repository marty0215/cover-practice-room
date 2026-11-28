/* 템포 지도: 구간별 BPM·박자·마디 수 목록으로 박 시각 계획을 만들고, 비율 연습(모든 구간에 같은 비율)과 다시 계획(재생 중 비율 바꾸기)을 돕는 순수 함수.
   DOM·AudioContext 를 만지지 않는다(시험은 node 로 바로 부른다). 박 시각은 구간 시작 시각 + 박 번호 × 박 길이(곱셈)로 계산해 오차가 쌓이지 않는다.
   BPM 은 「박 단위 음표」 기준이다: unit 'q' = 4분음표, 'dq' = 점4분음표, 'e' = 8분음표. 박 길이 = 60 / BPM 초(단위가 무엇이든). */
(function(root){
'use strict';
const round1=x=>Math.round(x*10)/10;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const BPM_MIN=30,BPM_MAX=300;
const UNITS={q:4,dq:6,e:2};                       // 박 하나가 16분음표 몇 개인가
const UNIT_KO={q:'4분음표',dq:'점4분음표',e:'8분음표'},UNIT_SYM={q:'♩',dq:'♩.',e:'♪'};
const DENS=[2,4,8,16];
const METERS={'2/4':[2],'3/4':[3],'4/4':[4],'5/4':[3,2],'6/8':[3,3],'7/8':[2,2,3],'9/8':[3,3,3],'12/8':[3,3,3,3],'5/8':[3,2]}; // 묶음(박 수). 합이 한 마디 박 수와 같을 때만 쓴다
const defaultUnit=(num,den)=>den===8?(num>=6&&num%3===0?'dq':'e'):den===16?'e':'q';
function beatsPerBar(num,den,unit){if(!(num>=1)||!DENS.includes(den)||!UNITS[unit])return 0;const sx=num*16/den,b=sx/UNITS[unit];return Number.isInteger(b)&&b>=1?b:0}
function unitsFor(num,den){return Object.keys(UNITS).filter(u=>beatsPerBar(num,den,u)>0)}
function parseGroups(str,beats){if(typeof str!=='string')return null;const p=str.split(/[+,\s]+/).filter(Boolean);if(!p.length||p.length>32)return null;const g=[];for(const x of p){if(!/^\d+$/.test(x))return null;const n=+x;if(n<1)return null;g.push(n)}return g.reduce((a,b)=>a+b,0)===beats?g:null}
function groupsOk(g,beats){return Array.isArray(g)&&g.length>0&&g.length<=32&&g.every(x=>Number.isInteger(x)&&x>=1)&&g.reduce((a,b)=>a+b,0)===beats}
function normSection(s){
 if(!s||typeof s!=='object')return null;
 const bpm=Number(s.bpm);if(s.bpm===''||s.bpm===null||!isFinite(bpm))return null;
 const num=s.num===undefined?4:Math.round(Number(s.num)),den=s.den===undefined?4:Math.round(Number(s.den));
 if(!(num>=1&&num<=15)||!DENS.includes(den))return null;
 const bars=Math.round(Number(s.bars));if(!(bars>=1&&bars<=999))return null;
 let unit=UNITS[s.unit]&&beatsPerBar(num,den,s.unit)?s.unit:defaultUnit(num,den);const nb=beatsPerBar(num,den,unit);if(!nb)return null;
 let groups=null;if(Array.isArray(s.groups))groups=groupsOk(s.groups,nb)?s.groups.slice():null;else if(typeof s.groups==='string')groups=parseGroups(s.groups,nb);
 if(!groups){const m=METERS[num+'/'+den];groups=m&&groupsOk(m,nb)?m.slice():[nb]}
 const o={name:String(s.name==null?'':s.name).slice(0,12),bpm:round1(clamp(bpm,BPM_MIN,BPM_MAX)),num,den,unit,bars,groups};
 if(Array.isArray(s.chords)&&s.chords.length===bars&&s.chords.every(c=>typeof c==='string'))o.chords=s.chords.map(c=>c.slice(0,24));
 return o}
const accOf=(groups,nb)=>{const a=new Array(nb).fill(0);let i=0;for(const g of groups){a[i]=i===0?2:1;i+=g}return a};

/* ---- 비율: 모든 구간에 같은 비율. 구간마다 따로 자르지 않고, 모든 구간이 [min,max] 안에 드는 공통 비율 범위로 제한한다 ---- */
function ratioLimits(bases,{min=BPM_MIN,max=BPM_MAX}={}){let lo=0,hi=Infinity;for(const b of bases)if(b>0){lo=Math.max(lo,min/b);hi=Math.min(hi,max/b)}if(!isFinite(hi))hi=10;return {lo:Math.min(lo,1),hi:Math.max(hi,1)}}
function clampRatio(bases,r,o){const L=ratioLimits(bases,o),x=!(r>0)||!isFinite(r)?1:r;const y=clamp(x,L.lo,L.hi);return {ratio:Math.abs(y-1)<1e-9?1:y,clamped:y!==x,lo:L.lo,hi:L.hi}}
function applyRatio(bases,ratio,{min=BPM_MIN,max=BPM_MAX}={}){if(ratio===1)return bases.slice();return bases.map(b=>round1(clamp(b*ratio,min,max)))}
function scaleTempos(bases,anchor,target,o){const b=bases[anchor];if(!(b>0)||!isFinite(target))return {ratio:1,bpms:bases.slice(),clamped:false};
 const c=clampRatio(bases,target/b,o),bpms=applyRatio(bases,c.ratio,o);if(c.ratio!==1&&!c.clamped)bpms[anchor]=round1(target);return {ratio:c.ratio,bpms,clamped:c.clamped}}
const beatSec=bpm=>60/bpm;

/* ---- 계획: 박 시각 목록. t 는 계획 시작 = 0 기준 초 ---- */
function buildPlan(sections,ratio,o={}){
 sections=sections.map(s=>s&&s.groups&&s.unit?s:normSection(s)||s); /* unit·groups 를 안 적은 간단한 구간도 받는다 */
 const from=o.from||{s:0,bar:0,beat:0},only=o.only>=0?o.only|0:-1,n=sections.length,ev=[],secT=new Array(n).fill(null);
 const bpms=applyRatio(sections.map(s=>s.bpm),ratio),nbOf=s=>beatsPerBar(s.num,s.den,s.unit)||s.num;
 const first=only>=0?only:0,last=only>=0?only:n-1;if(!n||first>=n||first<0)return {ev,end:0,secT};
 let cursor=0,p0;
 if(from.s===-1&&o.countIn){p0={s:first,bar:0,beat:0}}
 else if(from.s>=0&&from.s<n&&(only<0||from.s===only))p0={s:from.s,bar:from.bar|0,beat:from.beat|0};
 else p0={s:first,bar:0,beat:0};
 if(o.countIn){const sc=sections[first],nb=nbOf(sc),acc=accOf(sc.groups,nb),bt=beatSec(bpms[first]),k0=from.s===-1?Math.min(nb,Math.max(0,from.beat|0)):0;
  for(let k=k0;k<nb;k++)ev.push({t:(k-k0)*bt,s:-1,bar:0,beat:k,acc:acc[k]});cursor=(nb-k0)*bt}
 for(let j=p0.s;j<=last;j++){const sc=sections[j],nb=nbOf(sc),acc=accOf(sc.groups,nb),bt=beatSec(bpms[j]),total=sc.bars*nb,i0=j===p0.s?Math.min(total,p0.bar*nb+p0.beat):0;
  secT[j]=cursor;for(let i=i0;i<total;i++)ev.push({t:cursor+(i-i0)*bt,s:j,bar:Math.floor(i/nb),beat:i%nb,acc:acc[i%nb]});cursor+=(total-i0)*bt}
 return {ev,end:cursor,secT}}
/* t 시각이 어느 박 위인가(마지막으로 시작한 박). 첫 박 전이면 i=-1(위치는 첫 박). next = 다음 구간 시작 */
function posAt(plan,t){const ev=plan.ev;if(!ev.length)return {i:-1,s:0,bar:0,beat:0,next:null};
 let lo=0,hi=ev.length-1,i=-1;while(lo<=hi){const m=(lo+hi)>>1;if(ev[m].t<=t){i=m;lo=m+1}else hi=m-1}
 const e=ev[Math.max(0,i)],ns=e.s+1,nt=ns>=0&&plan.secT[ns]!=null?plan.secT[ns]:null;return {i,s:e.s,bar:e.bar,beat:e.beat,next:nt!=null?{s:ns,t:nt}:null}}
/* 재생 중 비율(또는 구간 BPM)이 바뀔 때: 아직 예약하지 않은 첫 박 k 의 음악 위치부터 새 계획. at = 그 박의 옛 시각(엔진은 t0 += at).
   k 가 끝(모두 예약됨)이면: 반복(o.repeat)이면 다음 바퀴를 새 비율로, 아니면 빈 계획(at = 옛 끝). 나머지 계획을 반복에 쓰지 않도록 반복 바퀴는 엔진이 전체 계획을 따로 든다 */
function replan(sections,plan,k,ratio,o={}){const only=o.only>=0?o.only|0:-1;
 if(k>=plan.ev.length)return {plan:o.repeat?buildPlan(sections,ratio,{only}):{ev:[],end:0,secT:new Array(sections.length).fill(null)},at:plan.end};
 const e=plan.ev[Math.max(0,k)];return {plan:buildPlan(sections,ratio,{from:{s:e.s,bar:e.bar,beat:e.beat},only,countIn:e.s===-1}),at:e.t}}

/* ---- 곡에서 가져오기 ---- */
function secBpmFromBeats(bm,b0,b1){if(!Array.isArray(bm))return null;const a=Math.max(0,b0|0),b=Math.min(bm.length-1,b1|0),d=[];for(let i=a;i<b;i++){const x=bm[i+1]-bm[i];if(x>0&&isFinite(x))d.push(x)}
 if(d.length<2)return null;d.sort((x,y)=>x-y);const m=d.length>>1,med=d.length%2?d[m]:(d[m-1]+d[m])/2;return round1(60/med)}
function sectionsFromSong({bpm,bm=null,bars,segs=null,chords=[],split=null}={}){
 bars=Math.max(1,bars|0);let list=[];
 if(Array.isArray(segs)){for(const s of segs){const a=Math.max(0,s&&s.a|0),b=Math.min(bars,s&&s.b|0);if(b>a)list.push({a,b,l:s.l==null?'':String(s.l)})}}
 if(!list.length){if(bars<=8)list=[{a:0,b:bars,l:''}];else for(let a=0;a<bars;a+=8)list.push({a,b:Math.min(bars,a+8),l:''})}
 const cnt={};
 return list.map((s,i)=>{let name;if(s.l){cnt[s.l]=(cnt[s.l]||0)+1;name=s.l+cnt[s.l]}else name=String(i+1);
  const own=bm?secBpmFromBeats(bm,s.a*4,Math.min(s.b*4,bm.length-1)):null,v=own!=null?own:bpm,o={name,bpm:v,num:4,den:4,unit:'q',bars:s.b-s.a};
  if(Array.isArray(chords)&&chords.length){const cs=[];for(let b=s.a;b<s.b;b++){const sp=split&&split[b];cs.push(sp&&sp.a&&sp.b?sp.a+'|'+sp.b:String(chords[b]||''))}o.chords=cs}
  return normSection(o)}).filter(Boolean)}
/* 곡 연습 속도(%)로 바꾸기: 기준 구간의 BPM 에 맞는 정수 %(25~110), 실제 BPM 은 그 %로 계산 */
function songRate(base,target,{min=25,max=110}={}){if(!(base>0)||!isFinite(target))return {pct:100,bpm:round1(base>0?base:0),clamped:false};
 const raw=Math.round(100*target/base),pct=clamp(raw,min,max);return {pct,bpm:songBpm(base,pct),clamped:pct!==raw}}
const songBpm=(base,pct)=>pct===100?base:round1(base*pct/100); // 100%면 곱하지 않고 원래 값을 그대로(정확 복귀)

/* ---- 저장 모양 ---- */
const LIM={songs:200,secs:64,lists:50,items:200,title:40};
function newId(prefix,now,rnd){return prefix+'-'+Math.floor(now).toString(36)+Math.floor(rnd()*46656).toString(36).padStart(3,'0')}
const str=(x,n)=>String(x==null?'':x).slice(0,n);
function normSong(s,i){if(!s||typeof s!=='object')return null;
 const secs=(Array.isArray(s.sections)?s.sections:[]).slice(0,LIM.secs).map(normSection).filter(Boolean);if(!secs.length)return null;
 const id=typeof s.id==='string'&&s.id&&s.id.length<=40?s.id:'m-x'+i;
 let src=null;if(s.src&&typeof s.src==='object'){if(s.src.kind==='upload')src={kind:'upload',name:str(s.src.name,40)};else if(s.src.kind==='sample')src={kind:'sample',id:str(s.src.id,20)}}
 const bases=secs.map(x=>x.bpm),r=clampRatio(bases,typeof s.ratio==='number'?s.ratio:1).ratio;
 return {id,title:str(s.title,LIM.title)||'이름 없음',key:str(s.key,8),ratio:r,src,sections:secs,at:typeof s.at==='number'&&isFinite(s.at)?s.at:0}}
function normStore(obj){const o=obj&&typeof obj==='object'?obj:{},songs=[],seen=new Set();
 (Array.isArray(o.songs)?o.songs:[]).forEach((s,i)=>{if(songs.length>=LIM.songs)return;const x=normSong(s,i);if(!x||seen.has(x.id))return;seen.add(x.id);songs.push(x)});
 const lists=[],ls=new Set();
 (Array.isArray(o.lists)?o.lists:[]).forEach((l,i)=>{if(lists.length>=LIM.lists||!l||typeof l!=='object')return;const id=typeof l.id==='string'&&l.id&&l.id.length<=40?l.id:'l-x'+i;if(ls.has(id))return;ls.add(id);
  const items=(Array.isArray(l.items)?l.items:[]).filter(x=>typeof x==='string'&&seen.has(x)).slice(0,LIM.items),g=Math.round(Number(l.gap));
  lists.push({id,title:str(l.title,LIM.title)||'셋리스트',items,gap:g>=0&&g<=30?g:4,auto:!!l.auto})});
 const c=o.cur&&typeof o.cur==='object'?o.cur:{};
 return {v:1,songs,lists,cur:{song:seen.has(c.song)?c.song:songs.length?songs[0].id:null,list:ls.has(c.list)?c.list:null}}}
/* 가져오기 합치기: 들어오는 곡·셋리스트는 모두 새 ID 를 받고(기존 것을 덮지 않음), 셋리스트의 곡 참조는 새 ID 로 바꾼다. 한도를 넘는 것은 더하지 않는다 */
function mergeStore(base,incoming,{now=Date.now(),rnd=Math.random}={}){
 const b=normStore(base),inc=normStore(incoming),map={},songs=b.songs.slice(),lists=b.lists.slice(),used=new Set([...songs.map(s=>s.id),...lists.map(l=>l.id)]);
 const fresh=p=>{let id;do{id=newId(p,now,rnd)}while(used.has(id));used.add(id);return id};let addS=0,addL=0;
 for(const s of inc.songs){if(songs.length>=LIM.songs)break;const id=fresh('m');map[s.id]=id;songs.push({...s,id});addS++}
 for(const l of inc.lists){if(lists.length>=LIM.lists)break;lists.push({...l,id:fresh('l'),items:l.items.map(x=>map[x]).filter(Boolean)});addL++}
 const st=normStore({songs,lists,cur:b.cur});return {store:st,addedSongs:addS,addedLists:addL,idMap:map}}
function removeSong(store,id){const b=normStore(store),songs=b.songs.filter(s=>s.id!==id),lists=b.lists.map(l=>({...l,items:l.items.filter(x=>x!==id)}));
 return normStore({songs,lists,cur:{song:b.cur.song===id?(songs[0]&&songs[0].id):b.cur.song,list:b.cur.list}})}

const api={BPM_MIN,BPM_MAX,UNITS,UNIT_KO,UNIT_SYM,METERS,LIM,round1,defaultUnit,beatsPerBar,unitsFor,parseGroups,normSection,accOf,ratioLimits,clampRatio,applyRatio,scaleTempos,beatSec,buildPlan,posAt,replan,secBpmFromBeats,sectionsFromSong,songRate,songBpm,newId,normStore,mergeStore,removeSong};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.TempoMap=api})(typeof window!=='undefined'?window:globalThis);
