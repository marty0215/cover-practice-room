/* 원곡 카피 반주 — 정해진 장르 패턴 대신 원곡이 실제로 친 자리·음에서 반주를 만든다(모델 없음, 신호·채보 음만).
   window.Copy / node: module.exports. 음은 [박 시작, 박 길이, midi, 세기] (박 = 박 지도 또는 고정 격자의 박 번호, 소수 그대로 = 격자에 맞추지 않음).
   - bass(notes): 채보 음 중 저음(≤ E3)을 단선율로: 같은 자리에 겹치면 가장 낮은 음, 다음 음이 오면 앞 음을 끊는다.
   - harm(notes, vocal): 채보 음 중 중음역(보컬 선율과 겹치는 음 제외)을 그대로. 같은 자리 묶음은 4음까지(낮은 쪽부터).
   - hits(fr, toB): 소리 대역 프레임에서 저음 타격(킥)·고음 타격(하이햇)·중고음 넓은 타격(스네어) 시각을 찾는다.
   - presence(fr, toB, bars): 마디마다 드럼·베이스·화음 악기가 원곡에 있는지(곡 안 상대값). */
(function(root){
const pct=(a,q)=>{const s=[...a].filter(Number.isFinite).sort((x,y)=>x-y);return s.length?s[Math.min(s.length-1,Math.floor(q*(s.length-1)))]:0};
const P={bassTop:52,bassMin:28,harmLo:45,harmHi:86,vocTol:1,maxPoly:4,clus:.08,minVel:52};
/* 저음 단선율 */
function bass(notes,o){o={...P,...o};const N=(notes||[]).filter(n=>n[2]>=o.bassMin&&n[2]<=o.bassTop&&n[3]>=o.minVel).sort((a,b)=>a[0]-b[0]||a[2]-b[2]),out=[];
 for(const n of N){const last=out[out.length-1];if(last&&n[0]-last[0]<o.clus){if(n[2]<last[2])out[out.length-1]=[last[0],Math.max(last[1],n[1]),n[2],Math.max(last[3],n[3])];continue}
  if(last&&last[0]+last[1]>n[0])last[1]=Math.max(.12,+(n[0]-last[0]).toFixed(3));out.push([n[0],n[1],n[2],n[3]])}
 return out}
/* 보컬 선율과 같은 음(같은 시각에 ±1반음, 옥타브 같은 음)은 반주에서 뺀다 */
function harm(notes,vocal,o){o={...P,...o};const V=(vocal||[]).slice().sort((a,b)=>a[0]-b[0]);let vi=0;
 const isVoc=n=>{while(vi<V.length&&V[vi][0]+V[vi][1]<n[0]-.25)vi++;for(let j=vi;j<V.length&&V[j][0]<=n[0]+.25;j++){const v=V[j];if(n[0]>=v[0]-.25&&n[0]<=v[0]+v[1]&&Math.abs(n[2]-v[2])<=o.vocTol)return true}return false};
 const N=(notes||[]).filter(n=>n[2]>o.bassTop-7&&n[2]>=o.harmLo&&n[2]<=o.harmHi&&n[3]>=o.minVel).sort((a,b)=>a[0]-b[0]),keep=[];for(const n of N)if(!isVoc(n))keep.push(n);
 const out=[];let i=0;while(i<keep.length){let j=i;while(j+1<keep.length&&keep[j+1][0]-keep[i][0]<o.clus)j++;const g=keep.slice(i,j+1).sort((a,b)=>a[2]-b[2]).filter((n,k,a)=>!k||n[2]!==a[k-1][2]).slice(0,o.maxPoly);for(const n of g)out.push([n[0],n[1],n[2],n[3]]);i=j+1}
 return out}
/* 대역 타격: 로그 에너지가 앞 프레임보다 오른 양(반파) → 곡 안 상대 문턱 넘는 극대값 */
function rise(a){const n=a.length,r=new Float32Array(n);for(let i=1;i<n;i++){const d=Math.log(a[i]+1e-12)-Math.log(Math.max(a[i-1],a[Math.max(0,i-2)])+1e-12);r[i]=d>0?d:0}return r}
function pick(r,fps,thr,gap){const out=[],g=Math.max(1,Math.round(gap*fps));for(let i=1;i<r.length-1;i++){if(r[i]<thr||r[i]<r[i-1]||r[i]<r[i+1])continue;if(out.length&&i-out[out.length-1]<g){if(r[i]>r[out[out.length-1]])out[out.length-1]=i;continue}out.push(i)}return out}
function hits(fr,toB,o){if(!fr||!fr.s)return null;o={q:.9,gap:.09,...o};const t0=fr.N/2/fr.sr,S=fr.s,res={}; /* 시각 = 창 가운데. 드럼 스템 어택 기준 부호 중앙 0~+23ms(9곡). 처음엔 모든 스템 어택 합 기준으로 −23ms 를 보고 +1프레임을 더했다가 드럼 스템 기준 +23ms 늦어 되돌림 */
 const lowR=rise(S.low),hiR=rise(S.hi),prR=rise(S.pres);
 const mk=(r,q)=>{const thr=Math.max(.35,pct(r.filter(x=>x>0),q));return pick(r,fr.fps,thr,o.gap).map(i=>({t:i/fr.fps+t0,s:r[i]}))};
 res.kick=mk(lowR,o.q);res.hat=mk(hiR,o.q);res.snare=mk(prR,o.q).filter(h=>{const i=Math.round((h.t-t0)*fr.fps);return S.flat[i]>pct(S.flat,.6)});
 if(toB)for(const k in res)res[k]=res[k].map(h=>({...h,b:toB(h.t)}));return res}
/* 마디마다 원곡에 있나: 저음 대역(베이스), 저음·고음 타격 밀도(드럼), 중음 대역(화음 악기). 곡 안 백분위 기준 */
function presence(fr,toB,bars,H){if(!fr||!fr.s)return null;const t0=fr.N/2/fr.sr,S=fr.s,acc=Array.from({length:bars},()=>({low:[],lm:[],n:0}));
 for(let i=0;i<fr.n;i++){const b=Math.floor(toB(i/fr.fps+t0)/4);if(b<0||b>=bars)continue;acc[b].low.push(S.low[i]);acc[b].lm.push(S.lm[i]);acc[b].n++}
 const med=a=>a.length?pct(a,.5):0,low=acc.map(x=>10*Math.log10(med(x.low)+1e-12)),lm=acc.map(x=>10*Math.log10(med(x.lm)+1e-12));
 const dens=k=>{const c=new Array(bars).fill(0);for(const h of (H&&H[k])||[]){const b=Math.floor(h.b/4);if(b>=0&&b<bars)c[b]++}return c},kd=dens('kick'),hd=dens('hat'),sd=dens('snare');
 const lowTop=pct(low,.9),lmTop=pct(lm,.9);
 return acc.map((x,b)=>({low:+(low[b]-lowTop).toFixed(1),lm:+(lm[b]-lmTop).toFixed(1),kick:kd[b],hat:hd[b],snare:sd[b]}))}
/* 드럼 카피: 원곡 타격 자리에 킥(36)·스네어(38)·하이햇(42) */
function drums(H,lo,hi){const D=[];if(!H)return D;const add=(k,p,v)=>{for(const h of H[k]||[])if(h.b>=lo&&h.b<hi)D.push([+h.b.toFixed(3),.1,p,Math.max(30,Math.min(120,Math.round(v*(.6+.4*Math.min(1,h.s/1.5)))))])};
 add('kick',36,104);add('snare',38,92);add('hat',42,56);return D.sort((a,b)=>a[0]-b[0])}
/* 마디별 악기 있음 판정(로지스틱): 코퍼스 9곡 중 조정 5곡(nova·eot·lostsky·onedream·battlescars)으로 맞춘 가중치, 보류 4곡 균형 정확도 드럼 0.84·베이스 0.87·화음 0.79(평가 전용 분리 스템 기준, 2026-11-16).
   특징 = presence() 의 low·lm(곡 상위 10% 대비 dB/10), 소리 대역 줄(bands perBar 0~1: low·lm·pres·hi·flat·perc), 박당 킥·하이햇·스네어 타격 수, 박당 저음·중음 채보 음 수 */
const PM={drums:{w:[1.08,-0.147,5.087,-0.523,1.842,0.777,0.424,0.546,1.021,-1.75,-0.938,-0.491,-1.114,1.253,-0.738,2.67,-1.018],thr:0.55,x6:1} /* 드럼만 특징 셋 더: 낮은 문턱(q .6) 킥·하이햇·스네어 타격 수/박. 곡 전체 상위 10% 타격만으로는 조용한 구간의 여린 드럼이 0개. 조정 5곡 재적합(2026-11-17, bench fit_drums_v3.py): 균형 정확도 조정 .936→.957·보류 .842→.880·새 곡 .812→.790(blue 하락), 헛편성 44→33·놓침 106→94 */,bass:{w:[1.757,0.362,-0.034,1.936,-0.417,1.16,-1.34,0.414,-0.106,-0.548,2.048,1.124,-1.447,-0.572],thr:0.4} /* 2026-11-17 'E2 아래 채보 음 수' 특징을 더했다가 되돌림: 조정·보류·새 곡은 조금 올랐지만(.860→.874 등) 실제 멀티트랙 새 곡(mixtape)에서 .95→.87, 조정에 안 쓴 7곡 평균 .842→.841 로 개선 근거가 없다(LESSONS 28) */,harm:{w:[0.683,0.1,-0.216,-0.801,-0.225,0.073,0.268,0.863,0.428,0.145,0.167,-0.119,2.459,0.78],thr:0.7}};
function featVec(x,row,nLo,nMid){const r=row||{},d=4;return [x.low/10,x.lm/10,r.low||0,r.lm||0,r.pres||0,r.hi||0,r.flat||0,r.perc||0,x.kick/d,x.hat/d,x.snare/d,Math.min(4,nLo/d),Math.min(8,nMid/d)/2]}
function prob(m,v){let z=m.w[m.w.length-1];for(let i=0;i<v.length;i++)z+=m.w[i]*v[i];return 1/(1+Math.exp(-z))}
/* plan: 마디마다 {drums,bass,harm} 있음(참/거짓)과 확률. rows = Bands.perBar 결과(rows[].id/v), notes = 채보 음(박) */
function plan(pr,rows,notes,bars,pr6){if(!pr)return null;const R=rows&&rows.rows?rows.rows:[],cnt=Array.from({length:bars},()=>[0,0,0]);for(const n of notes||[]){const b=Math.floor(n[0]/4);if(b<0||b>=bars)continue;if(n[2]<=52)cnt[b][0]++;if(n[2]>45&&n[2]<=86)cnt[b][1]++;if(n[2]>=28&&n[2]<40)cnt[b][2]++}
 return pr.map((x,b)=>{const row={};for(const r of R)row[r.id]=r.v[b];const v=featVec(x,row,cnt[b][0],cnt[b][1]),vs=[...v,Math.min(4,cnt[b][2]/4)],v6=[...v,...(pr6&&pr6[b]?[pr6[b].kick/4,pr6[b].hat/4,pr6[b].snare/4]:[0,0,0])],p={};for(const k in PM)p[k]=+prob(PM[k],PM[k].sub?vs:PM[k].x6?v6:v).toFixed(3);return {drums:p.drums>=PM.drums.thr,bass:p.bass>=PM.bass.thr,harm:p.harm>=PM.harm.thr,p}})}
/* 파형 어택: 소리 대역 프레임의 스펙트럼 플럭스(flux) 극대값. 곡 안 상대 문턱(0 아닌 값의 q 백분위) */
function onsets(fr,o){if(!fr||!fr.s||!fr.s.flux)return [];o={q:.5,gap:.07,...o};const f=fr.s.flux,thr=pct(Array.from(f).filter(x=>x>0),o.q),t0=fr.N/2/fr.sr;return pick(f,fr.fps,thr,o.gap).map(i=>i/fr.fps+t0)}
/* 채보 음을 가장 가까운 파형 어택(박 단위 목록 ob)으로 옮긴다. tol(박) 안에 어택이 없으면 drop 이면 버리고 아니면 그대로. 끝 시각은 유지 */
function snap(notes,ob,tol,drop){const out=[];if(!ob||!ob.length)return notes.slice();for(const n of notes){let lo=0,hi=ob.length-1;while(lo<hi){const m=(lo+hi)>>1;if(ob[m]<n[0])lo=m+1;else hi=m}let best=null;for(const j of [lo-1,lo]){if(j<0||j>=ob.length)continue;const d=Math.abs(ob[j]-n[0]);if(d<=tol&&(best==null||d<Math.abs(best-n[0])))best=ob[j]}
  if(best==null){if(!drop)out.push(n.slice());continue}const end=n[0]+n[1];out.push([+best.toFixed(3),+Math.max(.1,end-best).toFixed(3),n[2],n[3]])}return out}
/* 화음 악기 소리 판정: 채보 음 3개 이상이 60ms 안에 함께 시작하는 묶음 중, 처음과 끝 음이 25ms 넘게 벌어진(긁거나 뜯은) 비율.
   사람이 친 기타 스트럼·아르페지오는 줄마다 시차가 있고, 프로그래밍한 신스 화음은 한 프레임에 함께 난다.
   코퍼스 9곡: 기타가 큰 곡 onedream .76·battlescars .55·easy .54·lostsky .49, 전자음악 .19~.41 → 문턱 .45(표본 내, 기타 곡 4개 중 보류 곡은 easy 1개) */
function strumRate(notes,spb){const N=(notes||[]).filter(n=>n[2]>45&&n[2]<=84).map(n=>n[0]*spb).sort((a,b)=>a-b);let i=0,cl=0,wide=0;while(i<N.length){let j=i;while(j+1<N.length&&N[j+1]-N[i]<.06)j++;if(j-i+1>=3){cl++;if(N[j]-N[i]>.025)wide++}i=j+1}return cl>=20?wide/cl:null}
/* 화음 소리 판단의 확신: 줄 시차 비율이 문턱 .45 에서 .06 안이면 '애매'. 코퍼스 11곡 중 애매 4곡(lostsky .49·blue .49 = 기타+신스가 섞인 곡, manchild .41 = 오판, energy .41)이고 뚜렷 7곡은 모두 맞았다(표본 내).
   애매하면 사이트가 기타·건반을 바로 바꿔 들어 보게 한다 */
function instJudge(sr,thr=.45,band=.06){if(sr==null)return {inst:'keys',close:true,sr:null};return {inst:sr>=thr?'guitar':'keys',close:Math.abs(sr-thr)<band,sr}}
/* 추천 키: 보컬 선율(박 또는 초 단위 [시작,길이,midi]) 이 내 음역 [lo,hi] 의 양 끝 1반음 안쪽에 드는 시간 비율이 가장 큰 이동(−6~+6).
   같으면 덜 옮기는 쪽, 0 보다 5%p 넘게 나아질 때만 옮긴다 */
function keyFit(vocal,lo,hi){const V=(vocal||[]).filter(n=>n&&isFinite(n[1])&&n[1]>0&&isFinite(n[2]));if(!V.length||!(hi-lo>=4))return null;const tot=V.reduce((a,n)=>a+n[1],0),fit=s=>V.reduce((a,n)=>a+(n[2]+s>=lo+1&&n[2]+s<=hi-1?n[1]:0),0)/tot;
 const f0=fit(0);let best=0,bf=f0;for(let d=1;d<=6;d++)for(const s of [-d,d]){const f=fit(s);if(f>bf+1e-9){best=s;bf=f}}
 if(bf-f0<=.05){best=0;bf=f0}const ps=V.map(n=>n[2]).sort((a,b)=>a-b);return {shift:best,fit0:+f0.toFixed(3),fit:+bf.toFixed(3),p10:ps[Math.floor(.1*(ps.length-1))],p90:ps[Math.floor(.9*(ps.length-1))]}}
/* 화음 음 옮기기: 어택(tol 안)이 있으면 그 자리로, 없으면 버리되 3음 이상이 30ms 안에 함께 시작하는 화음 묶음이면 채보 자리 그대로 남긴다(어택 검출이 놓친 여린 화음).
   11곡(out/h_c3): 화음 음 F 조정 .354→.376·보류 .440→.453·새 곡 .455→.490, 반주 어택 50ms 안 비율 .606→.596·헛편성 238→241. 2음 묶음까지 남기면 음 F 는 더 오르지만 어택 비율 .566(박이 흐려짐) */
function snapHarm(notes,ob,tol,cw,minClus=3){const ts=notes.map(n=>n[0]).sort((a,b)=>a-b),cnt=t=>{let lo=0,hi=ts.length;while(lo<hi){const m=(lo+hi)>>1;if(ts[m]<t-cw)lo=m+1;else hi=m}let c=0;for(let j=lo;j<ts.length&&ts[j]<=t+cw;j++)c++;return c};
 const out=[];for(const n of notes){const s=snap([n],ob,tol,true);if(s.length)out.push(s[0]);else if(cnt(n[0])>=minClus)out.push(n.slice())}return out}
/* 드럼 채우기(지우지 않음): 대역 타격 검출이 여린 하이햇·스네어를 놓친다. G 마디 묶음에서 드럼이 있는 마디의 frac 이상이 친 16분 칸(소리마다)을 이 마디가 놓쳤으면,
   다른 마디들이 실제로 친 칸 안 위치(박 격자가 아니라 원곡 자리)의 중앙과 세기 중앙으로 더한다. 묶음 안 드럼 있는 마디가 3개 미만이면 하지 않는다.
   조정 5곡 드럼 어택 F .650→.678(G 8·frac .5 가 최고), 보류 .537→.547·새 곡 .565→.590·실제 멀티트랙 .73→.79(2026-11-17). 다수결로 '지우기'까지 하면 나빴다(LESSONS 5) */
function fillDrums(D,pl,G=8,frac=.5){if(!pl||!D||!D.length)return D||[];const by={};for(const n of D){const bar=Math.floor(n[0]/4),sl=Math.round((n[0]-bar*4)*4);if(sl<0||sl>15)continue;const k=n[2]+':'+Math.floor(bar/G);((by[k]=by[k]||{})[sl]=by[k][sl]||[]).push({bar,off:n[0]-bar*4,v:n[3]})}
 const out=D.slice();for(const k in by){const [p,g]=k.split(':').map(Number),bars=[];for(let b=g*G;b<g*G+G&&b<pl.length;b++)if(pl[b]&&pl[b].drums)bars.push(b);if(bars.length<3)continue;
  for(const sl in by[k]){const hs=by[k][sl],have=new Set(hs.map(h=>h.bar));if(have.size<Math.ceil(frac*bars.length)||have.size>=bars.length)continue;const offs=hs.map(h=>h.off).sort((a,b)=>a-b),vs=hs.map(h=>h.v).sort((a,b)=>a-b),off=offs[offs.length>>1],v=vs[vs.length>>1];
   for(const b of bars)if(!have.has(b))out.push([+(b*4+off).toFixed(3),.1,p,v])}}
 return out.sort((a,b)=>a[0]-b[0])}
const api={fillDrums,snapHarm,instJudge,keyFit,strumRate,onsets,snap,bass,harm,hits,presence,drums,plan,featVec,prob,PM,rise,pick,P};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.Copy=api})(typeof window!=='undefined'?window:globalThis);
