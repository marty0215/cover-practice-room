/* 박 지키기 순수 함수(소리·화면 객체를 만지지 않는다): 파트별 소리(버퍼 재생)의 박 시각, 클릭이 들릴 마디, 반주 줄이기 순서, 탭 시각 변환·채점.
   모든 시각은 AudioContext 시간(초) 한 기준이다. 예약한 소리가 스피커에서 나오는 시각 = 예약 시각이므로, 탭도 같은 축(스피커에서 나온 소리의 시각)으로 바꿔 비교한다.
   window.Pulse / node: module.exports. */
(function(root){
const EPS=1e-9;

/* 파트별 소리(한 시각에 start 한 버퍼)의 박 시각. st={t0: 재생 시작 ctx 시각, off: 시작 버퍼 위치(초), la/lb: 반복 구간(버퍼 초), lp: 반복 여부, end: 버퍼 길이(없으면 무한)}.
   sOf(b) = 박 b 의 버퍼 위치(초), bOf(초) = 그 역. [from,to) 안에 오는 박의 ctx 시각을 오름차순으로 낸다(반복이면 같은 박 번호가 바퀴마다 다시 나온다). 반복 감기는 여기서 푼다 */
function audioBeatTimes(st,sOf,bOf,from,to){
 const out=[];if(!st||!(to>from))return out;
 const t0=st.t0,off=st.off||0,end=st.end==null?Infinity:st.end,lo=Math.max(from,t0);
 const lap=(Ts,p0,p1)=>{const pa=Math.max(p0,p0+(lo-Ts)),pb=Math.min(p1,p0+(to-Ts));if(!(pb>pa))return;
  let b=Math.max(0,Math.floor(bOf(pa))-1);while(sOf(b)<pa-EPS)b++;
  for(;;b++){const s=sOf(b);if(s>=pb-EPS)break;out.push({t:Ts+(s-p0),b})}};
 const lp=!!st.lp&&st.lb>st.la;
 if(!lp){lap(t0,off,end);return out}
 const la=st.la,lb=st.lb,L=lb-la;
 if(off<lb)lap(t0,off,lb);
 const T1=t0+Math.max(0,lb-off);
 for(let n=Math.max(0,Math.floor((lo-T1)/L)-1),g=0;g<4000;n++,g++){const Ts=T1+n*L;if(Ts>=to)break;lap(Ts,la,lb)}
 return out}

/* 클릭 묶음 「2-2」 = 2마디 듣고 2마디 쉼. '0'·빈 값 = 매 마디 */
function parseGap(s){const m=/^(\d+)-(\d+)$/.exec(String(s||''));if(!m)return {on:1,off:0};const on=+m[1],off=+m[2];return on>0&&off>0?{on,off}:{on:1,off:0}}
/* 그 마디(0부터)에서 클릭이 들리는가 */
function gapOn(bar,on,off){if(!(off>0))return true;if(!(on>0))return false;const n=on+off;return (((bar%n)+n)%n)<on}

/* 반주 줄이기: pass 번째 바퀴에서 끌 파트(order 앞에서부터 pass*step 개). 기존 파트 끄기 경로로만 쓴다 */
function fadeMuted(pass,{step=1,order=[]}={}){const n=Math.min(order.length,Math.max(0,Math.floor(pass))*Math.max(1,Math.floor(step)));return order.slice(0,n)}

/* 원곡 위 클릭을 켤 수 있는 상태인가(파트별 소리 + 속도 100% 일 때만) */
function clickState({mode,hasStems,stReady,stFail,rate}){
 if(mode!=='real')return {ok:true,why:''};
 if(!hasStems)return {ok:false,why:'이 곡은 한 파일로만 재생돼서 원곡 위 클릭을 켤 수 없어요. 합성 반주에서는 쓸 수 있어요.'};
 if(stFail)return {ok:false,why:'파트별 소리를 불러오지 못해 한 파일로 재생 중이라 클릭을 켤 수 없어요.'};
 if(!stReady)return {ok:false,why:'파트별 소리를 불러오는 중이에요. 끝나면 클릭을 켤 수 있어요.'};
 if(rate!==1)return {ok:false,why:'속도가 100%가 아니면 한 파일로 재생돼서 클릭을 켤 수 없어요. 속도 100%에서만 소리와 박을 맞출 수 있어요.'};
 return {ok:true,why:''}}

/* 예약 상태가 바뀌었는지 알아보는 표시: 이 값이 달라지면(탐색·반복 범위·속도·스템↔한 파일·클릭 끄기) 이미 예약한 클릭을 취소하고 새로 예약한다 */
function gridSig(st,{rate=1,on=false,stOn=false}={}){return [stOn?1:0,on?1:0,rate,st?[st.t0,st.off,st.la,st.lb,st.lp?1:0].join(','):''].join('|')}

/* 구간 목록이 없을 때 쓰는 마디 묶음 [{a,b,l}] */
function barGroups(bars,size=4){const o=[];for(let a=0;a<bars;a+=size)o.push({a,b:Math.min(bars,a+size),l:''});return o}

/* ---- 탭 시각 ----
   perfToCtx: 브라우저 입력 시각(performance.now 축, ms) → ctx 축. stamp = ctx.getOutputTimestamp(): contextTime 은 지금 스피커에서 나오는 샘플의 ctx 시각이므로, 변환 결과는 이미 「들린 시각」 축이다 */
function perfToCtx(perfMs,stamp){return stamp.contextTime+(perfMs-stamp.performanceTime)/1000}
/* 탭을 「들린 시각」 축의 ctx 초로. 출력 지연은 둘 중 한 경로에서만 한 번 반영한다:
   (1) getOutputTimestamp 가 쓸 만하면 그 값(출력 지연이 이미 들어 있음, 따로 빼지 않음)
   (2) 없으면 ctx.currentTime 은 소리를 만드는 쪽 시계라 스피커보다 lat 만큼 앞서므로 lat 를 한 번 뺀다. 목표 박 시각에는 어떤 경우에도 지연을 더하지 않는다 */
function tapCtxTime(perfMs,{stamp=null,ctxNow=0,perfNow=0,lat=0}={}){
 if(stamp&&isFinite(stamp.contextTime)&&isFinite(stamp.performanceTime)&&stamp.performanceTime>0)return perfToCtx(perfMs,stamp);
 return ctxNow-(perfNow-perfMs)/1000-(isFinite(lat)&&lat>0?lat:0)}

/* 가장 가까운 박과의 차(ms, +늦음). beats: ctx 초 오름차순 [{t,b}] */
function nearestDev(beats,t){const n=beats.length;if(!n)return null;let lo=0,hi=n-1;while(hi-lo>1){const m=(lo+hi)>>1;if(beats[m].t<=t)lo=m;else hi=m}
 const a=beats[lo],b=beats[hi],x=Math.abs(t-a.t)<=Math.abs(b.t-t)?a:b;return {b:x.b,dev:Math.round((t-x.t)*1000)}}

const tend=m=>m==null?null:Math.abs(m)<=15?'고름':m>0?'늦음':'빠름';
/* 탭 채점: 박 시각(ctx 초)·탭 시각(같은 축, 초)을 ms 로 바꿔 scoreFn(SingLab.scoreTaps) 한 번으로 짝짓고, 짝 결과를 구간별로 모은다. 지연을 더하지 않는다(위 tapCtxTime 이 이미 같은 축으로 맞춤).
   opts.from/to: 채점할 박 시간 범위(초, 아직 안 들린 앞 예약 박을 뺄 때). sections=[{a,b,l}](마디 [a,b)), beatOf[i]=beats[i] 의 박 번호 */
function tapReport(beats,taps,scoreFn,{tolMs=50,sections=null,beatOf=null,from=null,to=null}={}){
 const tg=[];beats.forEach((t,i)=>{if((from==null||t>=from)&&(to==null||t<=to))tg.push({t:t*1000,i})});
 const res=scoreFn(tg,taps.map(t=>t*1000),{tolMs}),N=res.notes||[];
 const agg=ns=>{const h=ns.filter(x=>x.dev!=null);return {n:ns.length,matched:h.length,
  score:ns.length?Math.round(100*ns.reduce((s,x)=>s+(x.credit||0),0)/ns.length):0,
  meanSigned:h.length?Math.round(h.reduce((s,x)=>s+x.dev,0)/h.length):null,meanAbs:h.length?Math.round(h.reduce((s,x)=>s+Math.abs(x.dev),0)/h.length):null}};
 const all={score:res.score,meanSigned:res.meanSigned,meanAbs:res.meanAbs,matched:res.matched,missed:res.missed,extra:res.extra,n:tg.length};
 const bySec=[];
 if(sections&&beatOf)for(const s of sections){const ns=N.filter(x=>{const b=beatOf[x.i],bar=Math.floor(b/4);return b!=null&&bar>=s.a&&bar<s.b});if(!ns.length)continue;
  const g=agg(ns);bySec.push({label:s.l||`${s.a+1}–${s.b}마디`,a:s.a,b:s.b,n:g.n,matched:g.matched,score:g.score,meanSigned:g.meanSigned,meanAbs:g.meanAbs,tendency:tend(g.meanSigned)})}
 return {all,bySec,tendency:tend(all.meanSigned)}}

const api={audioBeatTimes,parseGap,gapOn,fadeMuted,clickState,gridSig,barGroups,perfToCtx,tapCtxTime,nearestDev,tapReport};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.Pulse=api})(typeof window!=='undefined'?window:globalThis);
