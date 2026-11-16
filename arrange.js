/* 편성 추정과 보컬 따라가기 — 브라우저 안 신호 처리만(모델 없음). window.Arrange / node: module.exports.
   1) profile(fr,notes,vocal,bpm,bars): 믹스 대역 프레임(bands.js frames)·채보 음(박 단위)·보컬 멜로디(박 단위)에서 곡 전체 특징을 잰다.
   2) classify(f): 특징 → 편성 종류(acoustic 통기타 중심 / piano 피아노 중심 / band 드럼·베이스 밴드 / electronic 전자)와
      반주 스타일·악기·근거 문장. 정답이 아니라 "추정"이다. 사람이 바꿀 수 있게 근거를 같이 낸다.
   3) energy(bandRows): 마디별 세기 0~1(원곡이 커지고 작아지는 흐름을 반주 밀도에 쓴다).
   4) vocalGrid(vocal,bars): 마디별 보컬 활동(8분 칸 8개)·가장 낮은 음 — 보컬이 부르는 동안은 반주를 비우고 낮게, 쉬는 곳에 채움.
   5) meter(fr,bpm): 3박 계열(3/4·6/8) 의심 신호. 사이트 반주는 4/4 전제라 경고만 한다. */
(function(root){
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),sig=(x,c,w)=>1/(1+Math.exp(-(x-c)/w)),mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:0;
function pctl(a,q){const b=a.filter(x=>x!=null&&isFinite(x)).sort((x,y)=>x-y);if(!b.length)return 0;const i=(b.length-1)*q,lo=Math.floor(i),hi=Math.ceil(i);return b[lo]+(b[hi]-b[lo])*(i-lo)}
/* 정규화 자기상관: 평균을 뺀 신호의 lag 상관 / 0-lag. 소수 lag 은 선형 보간 */
function acf(x,lag){const n=x.length;if(n<4||!(lag>0)||lag>=n-2)return 0;const m=mean(Array.from(x));let z=0;for(let i=0;i<n;i++)z+=(x[i]-m)*(x[i]-m);if(z<=0)return 0;
 const l0=Math.floor(lag),fr=lag-l0;let s=0;for(let i=0;i+l0+1<n;i++){const y=(x[i+l0]-m)*(1-fr)+(x[i+l0+1]-m)*fr;s+=(x[i]-m)*y}return s/z}
/* 대역 하나의 온셋 계열: log 에너지의 증가분(반파 정류) 에서 지역 평균(±8) 을 뺀 값 */
function bandOnset(e){const n=e.length,o=new Float32Array(n),r=new Float32Array(n);for(let i=1;i<n;i++)r[i]=Math.max(0,Math.log(e[i]+1e-12)-Math.log(e[i-1]+1e-12));
 for(let i=0;i<n;i++){let t=0,c=0;for(let j=Math.max(0,i-8);j<Math.min(n,i+8);j++){t+=r[j];c++}o[i]=Math.max(0,r[i]-t/c)}return o}
/* 박 길이 lag 근처(±3%)의 최대 자기상관 = 그 대역이 박마다 되풀이되는 정도 */
function pulse(x,lag){let b=0;for(const k of [-.03,-.015,0,.015,.03])b=Math.max(b,acf(x,lag*(1+k)));return b}

function profile(fr,notes,vocal,bpm,bars){
 const f={ok:false};if(!fr||!fr.s||!(fr.n>16)||!(bpm>0))return f;const s=fr.s,n=fr.n,fps=fr.fps,beat=fps*60/bpm;
 /* 소리 있는 프레임만(전체 합이 중앙값의 5% 이상) */
 const tot=new Float64Array(n);for(let i=0;i<n;i++)tot[i]=s.low[i]+s.lm[i]+s.pres[i]+s.hi[i];const med=pctl(Array.from(tot),.5),on=[];for(let i=0;i<n;i++)if(tot[i]>med*.05)on.push(i);
 if(on.length<16)return f;let L=0,M=0,P=0,H=0;for(const i of on){L+=s.low[i];M+=s.lm[i];P+=s.pres[i];H+=s.hi[i]}const T=L+M+P+H||1;
 f.low=L/T;f.lm=M/T;f.pres=P/T;f.hi=H/T;f.flat=pctl(on.map(i=>s.flat[i]),.5);
 f.side=s.tot?(()=>{let a=0,b=0;for(const i of on){a+=s.side[i];b+=s.tot[i]}return b>0?a/b:0})():0;
 /* 박 되풀이: 전체 온셋(flux)·저음 온셋(킥/베이스)·고음 온셋(하이햇·심벌, 8분 간격도 본다) */
 f.pulse=pulse(s.flux,beat);const lo=bandOnset(s.low),hi=bandOnset(s.hi);f.kick=pulse(lo,beat);f.hat=Math.max(pulse(hi,beat),pulse(hi,beat/2));
 /* 타격 밀도(초당): flux 지역 최대 가운데 평균+1σ 를 넘는 것 */
 {let m=0,m2=0;for(let i=0;i<n;i++){m+=s.flux[i];m2+=s.flux[i]*s.flux[i]}m/=n;const sd=Math.sqrt(Math.max(0,m2/n-m*m)),thr=m+sd;let c=0;for(let i=1;i<n-1;i++){const v=s.flux[i];if(v>thr&&v>=s.flux[i-1]&&v>s.flux[i+1])c++}f.hits=c/(n/fps)}
 /* 저음 온셋의 세기 비(킥이 있으면 저음 대역에 날카로운 증가가 많다) */
 {const a=Array.from(lo).sort((x,y)=>y-x);f.kickPeak=a.length?mean(a.slice(0,Math.max(1,Math.floor(a.length*.05)))):0}
 /* 채보 음: 동시에 3음 이상 울리는 화음 비율(스트럼·피아노 화음), 낮은 음(<E2+5) 비율, 지속 길이 */
 const N=(notes||[]).slice().sort((a,b)=>a[0]-b[0]);f.notes=N.length;
 if(N.length){let cl=0,ch=0,i=0;while(i<N.length){let j=i;while(j+1<N.length&&N[j+1][0]-N[i][0]<.09)j++;const k=j-i+1;cl++;if(k>=3)ch++;i=j+1}
  f.chordy=ch/cl;f.lowNote=N.filter(x=>x[2]<45).length/N.length;f.sustain=pctl(N.map(x=>x[1]),.5);f.span=pctl(N.map(x=>x[2]),.9)-pctl(N.map(x=>x[2]),.1)}
 else{f.chordy=0;f.lowNote=0;f.sustain=0;f.span=0}
 /* 보컬: 추정 보컬 음이 덮는 박 비율(정답 아님) */
 const B=Math.max(1,(bars||1)*4);let cov=0;for(const v of vocal||[])cov+=Math.min(v[1],2);f.vocal=clamp(cov/B,0,1);
 f.ok=true;return f}

/* 편성 판정. 각 점수 0~1, 근거 문장은 사람이 읽는 말로.
   임계값은 bench_20261116_arrange 의 조정용(tune) 합성 클립과 실제 곡 2개(우리 커버 t0015=밴드, eot=전자)로 정했다. 실제 어쿠스틱·피아노 녹음 검증은 0.
   드럼: 저음 비중(킥·베이스)이 있고 전체 온셋이 박마다 되풀이되거나, 중고음이 잡음처럼 거칠면(스네어·심벌·일그러진 기타) 있다고 본다.
   전자: 드럼이 있고 박 반복이 아주 규칙적이며 저음 비중이 크고 중고음이 매끈함(생 드럼 심벌의 거친 잡음이 적음). */
const TH={low:.15,pulse:.3,flat:.06,ePulse:.45,eLow:.55,eFlat:.05,sustain:.45};
function classify(f){
 if(!f||!f.ok)return {kind:'unknown',style:'pop',conf:0,reasons:['분석할 소리가 부족해 기본(팝)으로 둡니다.'],scores:{}};
 const drums=Math.max(sig(f.low,TH.low,.04)*sig(f.pulse,TH.pulse,.06),sig(f.flat,TH.flat,.015));
 const electronic=drums*sig(f.pulse,TH.ePulse,.05)*sig(f.low,TH.eLow,.05)*(1-sig(f.flat,TH.eFlat,.012));
 const piano=sig(f.sustain,TH.sustain,.08);
 const scores={drums:+drums.toFixed(2),electronic:+electronic.toFixed(2),piano:+piano.toFixed(2)};
 let kind,style,conf,why=[];const pct=x=>Math.round(x*100);
 if(drums>=.5){if(electronic>=.5){kind='electronic';style='pop';conf=electronic;why.push(`박마다 아주 규칙적으로 되풀이(${f.pulse.toFixed(2)})`,`저음 비중 큼(${pct(f.low)}%)`,`중고음이 매끈함(거친 정도 ${f.flat.toFixed(2)})`)}
  else{kind='band';style='rock';conf=drums;why.push(f.flat>=TH.flat?`중고음이 잡음처럼 거침(${f.flat.toFixed(2)}: 스네어·심벌·일그러진 기타 쪽)`:`저음(킥·베이스) 비중 ${pct(f.low)}%, 박마다 되풀이(${f.pulse.toFixed(2)})`)}}
 else{why.push(`드럼 신호 약함(저음 비중 ${pct(f.low)}%, 거친 정도 ${f.flat.toFixed(2)})`);
  if(piano>=.5){kind='piano';style='ballad';conf=Math.min(1-drums,piano);why.push(`채보 음이 길게 이어짐(중앙 ${f.sustain.toFixed(2)}박: 피아노·패드 쪽)`)}
  else{kind='acoustic';style='acoustic';conf=Math.min(1-drums,1-piano);why.push(`짧게 끊기는 화음이 많음(중앙 ${f.sustain.toFixed(2)}박: 스트럼 쪽)`)}}
 if(f.vocal>=.25)why.push(`보컬 추정 음이 곡의 ${pct(f.vocal)}%를 덮음 → 반주를 보컬에 맞춰 비움`);
 return {kind,style,conf:+clamp(conf,0,1).toFixed(2),reasons:why,scores}}
const KIND_KO={acoustic:'어쿠스틱(통기타 중심)',piano:'피아노 중심',band:'밴드(드럼·베이스)',electronic:'전자음악',unknown:'알 수 없음'};
/* 스타일별 악기 구성(반주 생성이 쓰는 것). 기타: strum=스트럼, power=파워 코드 8분 */
const KIT={acoustic:{guitar:'strum',drums:'light',keys:'soft'},ballad:{guitar:null,drums:'light',keys:'arp'},rock:{guitar:'power',drums:'full',keys:'pad'},pop:{guitar:null,drums:'full',keys:'comp'}};

/* 마디별 세기(0~1): bands.perBar rows 의 정규화 값(v) 중 저음·중저음·중고음·고음·타격의 평균 */
function energy(rows,bars){if(!rows||!rows.rows)return null;const ids=['low','lm','pres','hi','perc'],rs=rows.rows.filter(r=>ids.includes(r.id));if(!rs.length)return null;
 return Array.from({length:bars},(_,b)=>{const v=rs.map(r=>r.v[b]).filter(x=>x!=null&&isFinite(x));return v.length?+mean(v).toFixed(2):null})}

/* 보컬 활동 격자: 마디마다 8분 칸 8개(true=부름), 그 마디 보컬의 가장 낮은 음, 덮는 비율 */
function vocalGrid(vocal,bars){const g=Array.from({length:bars},()=>({act:new Array(8).fill(false),lo:null,cov:0}));
 for(const v of vocal||[]){const s=v[0],e=v[0]+v[1];for(let t=Math.floor(s*2);t<Math.ceil(e*2-1e-6);t++){const b=Math.floor(t/8),k=t%8;if(b>=0&&b<bars){g[b].act[k]=true}}const b0=Math.floor(s/4);if(b0>=0&&b0<bars)g[b0].lo=g[b0].lo==null?v[2]:Math.min(g[b0].lo,v[2])}
 for(const x of g)x.cov=x.act.filter(Boolean).length/8;return g}

/* 3박 계열 의심: 코드가 바뀌는 주기(화성 리듬). 채보 음(박 단위)으로 박마다 음 구성(12음 크로마)을 만들고,
   앞 박과 달라진 정도(새로움)가 3박마다 되풀이되는지 4박마다 되풀이되는지 비교한다. 6/8 처럼 박을 8분으로 잡은 경우를 위해 6·8 도 본다.
   onset 반복(fr)은 보조. 0~1, 0.6 이상이면 경고. 사이트 반주는 4/4 전제라 경고만 한다 */
function meter(fr,bpm,notes,beats){let nov=null;
 if(notes&&notes.length&&beats>=24){const B=Math.floor(beats),ch=Array.from({length:B},()=>new Float64Array(12));
  for(const n of notes){const s=Math.max(0,n[0]),e=Math.min(B,n[0]+Math.max(.25,n[1]));for(let b=Math.floor(s);b<Math.ceil(e)&&b<B;b++){const ov=Math.min(e,b+1)-Math.max(s,b);if(ov>0)ch[b][((n[2]%12)+12)%12]+=ov*(n[3]||80)/100}}
  nov=new Float32Array(B);for(let b=1;b<B;b++){let d=0,x=0,y=0;for(let k=0;k<12;k++){d+=ch[b][k]*ch[b-1][k];x+=ch[b][k]*ch[b][k];y+=ch[b-1][k]*ch[b-1][k]}nov[b]=x>0&&y>0?1-d/Math.sqrt(x*y):(x>0||y>0?1:0)}}
 let h3=0,h4=0;if(nov){h3=Math.max(acf(nov,3),acf(nov,6)*.8);h4=Math.max(acf(nov,4),acf(nov,8)*.8)}
 let o3=0,o4=0;if(fr&&fr.s&&bpm>0){const beat=fr.fps*60/bpm,lo=bandOnset(fr.s.low);o3=Math.max(pulse(fr.s.flux,3*beat),pulse(lo,3*beat));o4=Math.max(pulse(fr.s.flux,4*beat),pulse(lo,4*beat))}
 const t=(h3-h4)+.3*(o3-o4);return {h3:+h3.toFixed(3),h4:+h4.toFixed(3),o3:+o3.toFixed(3),o4:+o4.toFixed(3),triple:+sig(t,.08,.04).toFixed(2)}}

/* BPM 절반 제안: 보컬 음이 시작하는 간격(박)의 중앙값이 2박 가까이면 박을 두 배로 잘게 잡았을 수 있다(느린 발라드를 8분으로 센 경우).
   제안만 한다(자동으로 바꾸지 않음). 0.25박 안에 붙은 시작은 한 음절로 묶고, 4박 넘는 쉼은 뺀다 */
function tempoHint(vocal,bpm){const on=(vocal||[]).map(v=>v[0]).sort((a,b)=>a-b),st=[];for(const t of on)if(!st.length||t-st[st.length-1]>=.25)st.push(t);
 const d=[];for(let i=1;i<st.length;i++){const x=st[i]-st[i-1];if(x<=4)d.push(x)}if(d.length<12)return {ioi:null,half:false};const m=pctl(d,.5);
 return {ioi:+m.toFixed(2),half:bpm>=96&&m>=1.75&&bpm/2>=45,suggest:Math.round(bpm/2*10)/10}}

const api={profile,classify,energy,vocalGrid,meter,tempoHint,KIND_KO,KIT,TH,_acf:acf};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.Arrange=api})(typeof window!=='undefined'?window:globalThis);
