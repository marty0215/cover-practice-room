/* 보컬 스튜디오 연습 피드백의 순수 계산(6-D). DOM·캔버스·오디오 없음.
   입력은 index.html 따라 부르기가 이미 가진 값만 쓴다.
   - fr  : 따라 부르기 표본 [박, 음높이(MIDI, 이조 뺀 값), 가장 가까운 목표 음높이|null] 또는 null(소리 없음). 박은 지연 보정이 이미 빠진 값.
   - mel : 목표 음 [시작 박, 길이(박), 음높이(MIDI)] 배열(시작 박 순서) = fu.mel.
   - st  : 마디별 집계 {마디(0부터): {n:프레임, k:±50 cent 안 프레임, sum:cent 합}} = fu.st (기존 마디 표와 같은 값).
   cent 오차 = (내 음높이 - 목표) × 100. fold 면 한 옥타브 위·아래로 불러도 같은 음으로 본다(옥타브 무시).

   판정 규칙(전부 C 에 고정. 바꾸면 시험도 같이 바꾼다)
   1) 약한 구간: 마디의 표본 n ≥ MIN_BAR_N 이고 맞은 비율 k/n < WEAK_RATIO(60%) 이면 약한 마디. 표본이 모자란 마디는 약한 마디로도, 아닌 마디로도 세지 않는다(「표본 부족」).
      바로 이웃한 약한 마디는 한 구간으로 묶는다. 맞은 비율이 낮은 순(같으면 앞 마디 먼저)으로 최대 MAX_WEAK 개.
   2) 음별 안정성(측정): 목표 음의 15–90% 구간 표본의 cent 평균·표준편차. 표본 < STAB_MIN_N 이면 「표본 부족」.
   3) 비브라토(추정): 목표 음 안에서 끊김 없이 이어진 가장 긴 구간이 VIB_MIN_MS(400 ms) 이상이면 대상. 앞 VIB_SKIP_MS(80 ms)를 빼고 cent 곡선에서 추세(1차, 0.8초 이상이면 2차)를 지운 뒤
      VIB_HZ(3–9 Hz) 격자(0.1 Hz)마다 사인 하나를 최소제곱으로 맞춰 설명하는 비율(R²)이 가장 큰 주파수를 고른다. R² ≥ VIB_MIN_R2 이고 폭(사인 진폭) ≥ VIB_MIN_EXT(10 cent) 이면 비브라토,
      아니면 「비브라토 없음(추정)」. 구간 안에 1.5주기가 안 들어가는 주파수는 후보에서 뺀다. 폭 = ±진폭(cent).
   4) 시작 시각 편차(추정): 길이 ONS_MIN_NOTE_MS 이상, 시작 박 ≥ 0(카운트인 제외)이고 따라 부르기가 켜진 뒤(from)에 시작하는 음. 앞 음과 이어져(틈 150 ms 미만) 같은 음높이면 잴 수 없어 뺀다.
      음 시작 ONS_LEAD_MS 전부터(앞 음 끝 이후만) 처음으로 ±50 cent 안에 ONS_RUN 프레임 연속 들어온 시각 − 음 시작 = 편차(ms, +는 늦음). 음 길이의 80% 안에 못 들어오면 그 음은 뺀다. 표본 < ONS_MIN_N 이면 「표본 부족」.
   해석 문장은 아래 SENT·NOTE 표 안에서만 만든다(조건 → 문장). 숫자 칸만 바뀐다. */
(function(root){
'use strict';
const C={TOL:50,WEAK_RATIO:.6,MIN_BAR_N:25,MAX_WEAK:5,BIAS:25,
 STAB_MIN_N:12,STAB_HIGH:35,
 VIB_MIN_MS:400,VIB_SKIP_MS:80,VIB_HZ:[3,9],VIB_STEP:.1,VIB_MIN_EXT:10,VIB_MIN_R2:.4,VIB_MIN_CYC:1.5,VIB_WIDE:60,VIB_MIN_N:12,
 ONS_MIN_NOTE_MS:250,ONS_LEAD_MS:200,ONS_RUN:3,ONS_MIN_N:3,ONS_NEAR:40,ONS_GAP_MS:150,ONS_FRAC:.8};

/* ── 문장 표: [id, 종류(측정|추정), 문장 틀]. {칸}만 숫자·이름으로 바뀐다 ── */
const SENT=[
 ['w_hi','측정','{R}가 목표보다 평균 {M} cent 높게 들어갔어요(측정). 이 구간을 반복해 보세요.'],
 ['w_lo','측정','{R}가 목표보다 평균 {M} cent 낮게 들어갔어요(측정). 이 구간을 반복해 보세요.'],
 ['w_flat','측정','{R}는 평균 편차({M} cent)는 작지만 맞은 비율이 {P}%였어요(측정). 음마다 위아래로 흔들렸을 수 있어요(추정). 이 구간을 반복해 보세요.'],
 ['w_none','측정','맞은 비율이 60% 미만인 마디는 없었어요(측정).'],
 ['w_few','측정','표본이 충분한 마디가 없어 약한 구간을 가릴 수 없었어요(측정). 조금 더 길게 불러 보세요.'],
 ['s_unst','측정','{NAME} 음({B}마디)이 가장 흔들렸어요: 표준편차 {SD} cent(측정). 이 음을 길게 유지하는 연습을 해 보세요(제안).'],
 ['s_ok','측정','음별 표준편차는 최대 {SD} cent였어요(측정, 음 {N}개).'],
 ['s_few','측정','표본이 충분한 음이 없어 음별 안정성을 볼 수 없었어요(표본 부족, 측정).'],
 ['v_yes','추정','길게 낸 음 {N}개 중 {K}개에서 비브라토로 보이는 흔들림이 있었어요. 속도 평균 {HZ} Hz, 폭 평균 ±{C} cent(추정).'],
 ['v_wide','추정','폭이 넓은 편이라 맞은 비율을 낮출 수 있어요(추정). 폭을 줄여 불러 보는 연습을 해 보세요(제안).'],
 ['v_no','추정','길게 낸 음 {N}개 모두 비브라토 없음(추정).'],
 ['v_short','추정','길게 낸 음(0.4초 이상)이 없어 비브라토를 볼 수 없었어요(표본 부족, 추정).'],
 ['o_late','추정','음 시작이 목표보다 평균 {MS} ms 늦었어요(추정, 중앙값 {MED} ms, 음 {N}개). 가이드 박을 한 번 더 듣고 조금 일찍 들어가 보세요(제안).'],
 ['o_early','추정','음 시작이 목표보다 평균 {MS} ms 일찍 들어왔어요(추정, 중앙값 {MED} ms, 음 {N}개). 박을 한 번 더 세어 보고 들어가 보세요(제안).'],
 ['o_near','추정','음 시작은 목표와 비슷했어요(추정, 평균 {MS} ms, 중앙값 {MED} ms, 음 {N}개).'],
 ['o_few','추정','시작 시각을 잴 수 있는 음이 {N}개뿐이라 표본 부족이에요(추정).']];
/* 항상 붙는 안내(측정 한계). 해석이 아니라 읽는 법 */
const NOTE=[['o_note','시작 시각은 「지연 맞추기」 값과 마이크 지연에 따라 달라질 수 있어 참고 값입니다(추정).']];
const EMPTY='따라 부르기를 켜고 재생하며 부른 뒤 정지하면, 이 구역에 약한 구간·음별 안정성·비브라토·시작 시각이 나옵니다.';
const SENT_BY=Object.fromEntries(SENT.map(s=>[s[0],s]));
const esc=s=>s.replace(/[.*+?^$()|[\]\\]/g,'\\$&');
/* 문장 틀 → 정규식(칸은 한 줄 안의 아무 글자). {…} 는 esc 가 건드리지 않는다 */
const RE=SENT.concat(NOTE.map(n=>[n[0],'',n[1]])).map(s=>new RegExp('^'+esc(s[2]).replace(/\{[A-Z]+\}/g,'[^\\n]+?')+'$'));
function fixed(text){return RE.some(r=>r.test(text))}
function fill(id,v){const s=SENT_BY[id];if(!s)throw new Error('no sentence '+id);return s[2].replace(/\{([A-Z]+)\}/g,(m,k)=>{if(!(k in v))throw new Error('slot '+k+' for '+id);return String(v[k])})}
const sgn=n=>{const r=Math.round(n);return r>0?'+'+r:r===0?'0':String(r)};
const rangeTxt=(a,b)=>a===b?a+'마디':a+'–'+b+'마디';
const NN=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const noteName=m=>{const r=Math.round(m);return NN[((r%12)+12)%12]+(Math.floor(r/12)-1)};

function centErr(p,target,fold){if(p==null||target==null||!isFinite(p)||!isFinite(target))return null;let d=p-target;if(fold)d-=12*Math.round(d/12);return d*100}
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const median=a=>{const s=a.slice().sort((x,y)=>x-y),n=s.length;return n%2?s[(n-1)/2]:(s[n/2-1]+s[n/2])/2};
const sd=a=>{if(a.length<2)return 0;const m=mean(a);return Math.sqrt(a.reduce((s,x)=>s+(x-m)*(x-m),0)/(a.length-1))};

/* ── 1) 약한 구간 ── */
function weakSegments(st,o){o=o||{};const minN=o.minN==null?C.MIN_BAR_N:o.minN,ratio=o.ratio==null?C.WEAK_RATIO:o.ratio,max=o.max==null?C.MAX_WEAK:o.max;
 const bars=Object.keys(st||{}).map(Number).filter(b=>st[b]&&st[b].n>0).sort((a,b)=>a-b);let enough=0,few=0;const weak=[];
 for(const b of bars){const o2=st[b];if(o2.n<minN){few++;continue}enough++;if(o2.k/o2.n<ratio)weak.push(b)}
 const segs=[];let cur=null;
 for(const b of weak){if(cur&&b===cur.b+1)cur.b=b;else{cur={a:b,b};segs.push(cur)}}
 const out=segs.map(s=>{let n=0,k=0,sum=0;for(let b=s.a;b<=s.b;b++){const o2=st[b];n+=o2.n;k+=o2.k;sum+=o2.sum}return {a:s.a+1,b:s.b+1,n,k,ratio:k/n,mean:sum/n}});
 out.sort((x,y)=>x.ratio-y.ratio||x.a-y.a);
 return {segs:out.slice(0,max),total:out.length,enough,few}}

/* ── 3) 비브라토: 최소제곱 사인 맞춤 ── */
function solve(A,y){const n=A[0].length;const M=Array.from({length:n},()=>new Array(n+1).fill(0));
 for(let r=0;r<A.length;r++){const row=A[r];for(let i=0;i<n;i++){for(let j=0;j<n;j++)M[i][j]+=row[i]*row[j];M[i][n]+=row[i]*y[r]}}
 for(let i=0;i<n;i++){let p=i;for(let r=i+1;r<n;r++)if(Math.abs(M[r][i])>Math.abs(M[p][i]))p=r;if(Math.abs(M[p][i])<1e-12)return null;[M[i],M[p]]=[M[p],M[i]];
  for(let r=0;r<n;r++){if(r===i)continue;const f=M[r][i]/M[i][i];for(let j=i;j<=n;j++)M[r][j]-=f*M[i][j]}}
 return M.map((r,i)=>r[n]/r[i])}
function ss(A,y,x){let s=0;for(let r=0;r<A.length;r++){let e=y[r];for(let i=0;i<x.length;i++)e-=A[r][i]*x[i];s+=e*e}return s}
/* t(초) 배열·cent 배열 → {kind:'vib'|'none', hz, ext, r2} (표본이 모자라면 null) */
function vibrato(t,c,o){o=o||{};const n=t.length;if(n<(o.minN||C.VIB_MIN_N))return null;
 const dur=t[n-1]-t[0],t0=(t[0]+t[n-1])/2,hw=dur/2||1,u=t.map(x=>(x-t0)/hw),deg=dur>=.8?2:1;
 const base=u.map(x=>{const r=[1,x];if(deg>1)r.push(x*x);return r});const xb=solve(base,c);if(!xb)return null;const ss0=ss(base,c,xb);
 if(ss0<1e-9)return {kind:'none',hz:0,ext:0,r2:0};
 const lo=(o.hz||C.VIB_HZ)[0],hi=(o.hz||C.VIB_HZ)[1],step=o.step||C.VIB_STEP;let best=null;
 for(let f=lo;f<=hi+1e-9;f+=step){if(f*dur<C.VIB_MIN_CYC)continue;const w=2*Math.PI*f;
  const A=base.map((r,i)=>r.concat([Math.cos(w*(t[i]-t0)),Math.sin(w*(t[i]-t0))])),x=solve(A,c);if(!x)continue;
  const k=x.length,amp=Math.hypot(x[k-2],x[k-1]),r2=1-ss(A,c,x)/ss0;if(!best||r2>best.r2)best={hz:f,ext:amp,r2}}
 if(!best)return {kind:'none',hz:0,ext:0,r2:0};
 const yes=best.r2>=C.VIB_MIN_R2&&best.ext>=C.VIB_MIN_EXT;
 return {kind:yes?'vib':'none',hz:Math.round(best.hz*10)/10,ext:best.ext,r2:best.r2}}

/* ── 표본 정리 ── */
function lowerBound(F,b){let lo=0,hi=F.length;while(lo<hi){const m=(lo+hi)>>1;if(F[m].b<b)lo=m+1;else hi=m}return lo}
function estDt(F){const d=[];for(let i=1;i<F.length;i++){const x=F[i].t-F[i-1].t;if(x>0&&x<.2)d.push(x)}return d.length?median(d):.02}

/* 표본·목표 음 → 음마다 한 줄 + 요약. o = {spb(박당 초), fold, from(따라 부르기 시작 박)} */
function analyze(fr,mel,o){o=o||{};const spb=o.spb>0?o.spb:.5,fold=!!o.fold,from=Math.max(0,o.from==null?0:o.from),F=[];
 for(const f of fr||[]){if(f&&f[0]>=0&&f[0]>=from&&isFinite(f[1]))F.push({b:f[0],t:f[0]*spb,p:f[1]})}
 F.sort((a,b)=>a.b-b.b);const dt=estDt(F),gap=Math.max(3*dt,.06),notes=(mel||[]).slice().sort((a,b)=>a[0]-b[0]),rows=[];
 for(let i=0;i<notes.length;i++){const [s,d,p]=notes[i],i0=lowerBound(F,s),i1=lowerBound(F,s+d),inN=F.slice(i0,i1);
  const row={i,bar:Math.floor(s/4),start:s,dur:d,pitch:p,n:0,mean:null,sd:null,few:false,vib:null,onset:null,onsetTried:false};
  /* 2) 안정성 */
  const sw=F.slice(lowerBound(F,s+d*.15),lowerBound(F,s+d*.9+1e-9)).map(f=>centErr(f.p,p,fold));row.n=sw.length;
  if(sw.length>=C.STAB_MIN_N){row.mean=mean(sw);row.sd=sd(sw)}else if(sw.length>0)row.few=true;
  /* 3) 비브라토: 가장 긴 연속 구간 */
  if(inN.length){let bs=0,be=0,cs=0;for(let j=1;j<=inN.length;j++){if(j===inN.length||inN[j].t-inN[j-1].t>gap){if(j-cs>be-bs){bs=cs;be=j}cs=j}}
   const run=inN.slice(bs,be),rd=run.length?run[run.length-1].t-run[0].t+dt:0;
   if(rd*1000>=C.VIB_MIN_MS){const body=run.filter(f=>f.t>=run[0].t+C.VIB_SKIP_MS/1e3);row.vibMs=Math.round(rd*1000);
    row.vib=vibrato(body.map(f=>f.t),body.map(f=>centErr(f.p,p,fold)))}}
  /* 4) 시작 시각 */
  const prev=i>0?notes[i-1]:null;
  if(d*spb*1000>=C.ONS_MIN_NOTE_MS&&s>=0&&s>=from){
   const adj=prev&&(s-(prev[0]+prev[1]))*spb*1000<C.ONS_GAP_MS,same=prev&&(fold?Math.abs(((prev[2]-p)%12+12)%12)<.5||Math.abs(((prev[2]-p)%12+12)%12-12)<.5:Math.abs(prev[2]-p)<.5);
   if(!(adj&&same)){row.onsetTried=true;const lead=C.ONS_LEAD_MS/1e3/spb,from0=Math.max(s-lead,prev?Math.min(s,prev[0]+prev[1]):s-lead,from),j0=lowerBound(F,from0),j1=lowerBound(F,s+d*C.ONS_FRAC);
    for(let j=j0;j+C.ONS_RUN<=j1;j++){let ok=true;for(let q=0;q<C.ONS_RUN;q++){const f=F[j+q];if(Math.abs(centErr(f.p,p,fold))>C.TOL||(q&&f.t-F[j+q-1].t>gap)){ok=false;break}}
     if(ok){row.onset=(F[j].t-s*spb)*1000;break}}}}
  rows.push(row)}
 /* 요약 */
 const stR=rows.filter(r=>r.sd!=null),stab={n:stR.length,few:rows.filter(r=>r.few).length,max:null,avgSd:stR.length?mean(stR.map(r=>r.sd)):null};
 for(const r of stR)if(!stab.max||r.sd>stab.max.sd)stab.max=r;
 const vr=rows.filter(r=>r.vib),vy=vr.filter(r=>r.vib.kind==='vib'),
  vib={long:vr.length,yes:vy.length,hz:vy.length?mean(vy.map(r=>r.vib.hz)):null,ext:vy.length?mean(vy.map(r=>r.vib.ext)):null,maxExt:vy.length?Math.max(...vy.map(r=>r.vib.ext)):null};
 const od=rows.filter(r=>r.onset!=null).map(r=>r.onset),ons={n:od.length,tried:rows.filter(r=>r.onsetTried).length,mean:od.length?mean(od):null,median:od.length?median(od):null};
 return {rows,stab,vib,ons,dt,frames:F.length}}

/* ── 해석 문장(표에서만) ── */
function sentences(an,weak,st,o){o=o||{};const nm=o.name||noteName,out=[];
 const add=(id,v,extra)=>out.push(Object.assign({id,kind:SENT_BY[id][1],text:fill(id,v)},extra||{}));
 if(!weak.segs.length)add(weak.enough?'w_none':'w_few',{});
 for(const s of weak.segs){const v={R:rangeTxt(s.a,s.b),M:sgn(s.mean),P:Math.round(100*s.ratio)};
  add(s.mean>=C.BIAS?'w_hi':s.mean<=-C.BIAS?'w_lo':'w_flat',v,{seg:{a:s.a,b:s.b}})}
 const sb=an.stab;
 if(!sb.n)add('s_few',{});else if(sb.max.sd>=C.STAB_HIGH)add('s_unst',{NAME:nm(sb.max.pitch),B:sb.max.bar+1,SD:Math.round(sb.max.sd)});else add('s_ok',{SD:Math.round(sb.max.sd),N:sb.n});
 const vb=an.vib;
 if(!vb.long)add('v_short',{});
 else if(vb.yes){add('v_yes',{N:vb.long,K:vb.yes,HZ:vb.hz.toFixed(1),C:Math.round(vb.ext)});if(vb.ext>=C.VIB_WIDE)add('v_wide',{})}
 else add('v_no',{N:vb.long});
 const on=an.ons;
 if(on.n<C.ONS_MIN_N)add('o_few',{N:on.n});
 else{const v={MS:sgn(on.mean),MED:sgn(on.median),N:on.n};
  if(on.median>=C.ONS_NEAR)add('o_late',v);
  else if(on.median<=-C.ONS_NEAR)add('o_early',{MS:Math.abs(Math.round(on.mean)),MED:Math.abs(Math.round(on.median)),N:on.n});
  else add('o_near',v)}
 return out}

/* 한 번에: 화면이 쓰는 입구. 결과가 없으면 null */
function build(fr,mel,st,o){o=o||{};let n=0;for(const b of Object.keys(st||{}))n+=st[b].n||0;if(!n)return null;
 const weak=weakSegments(st,o),an=analyze(fr,mel,o),items=sentences(an,weak,st,o);let sum=0;for(const b of Object.keys(st))sum+=st[b].sum||0;
 return {weak,an,items,total:{n,mean:sum/n},sum:{weakN:weak.total,mean:sum/n,vibLong:an.vib.long,vibYes:an.vib.yes}}}

const api={C,SENT,NOTE,EMPTY,fixed,fill,sgn,rangeTxt,noteName,centErr,weakSegments,vibrato,analyze,sentences,build};
if(typeof module==='object'&&module.exports)module.exports=api;else root.VoiceFb=api;
})(typeof window!=='undefined'?window:globalThis);
