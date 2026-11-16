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

/* ───── 박 지도(beat map): 사람이 흔드는 템포를 따라가기 위해 고정 BPM 대신 박마다의 실제 시각을 쓴다 ─────
   T: 박 시각(초, 오름차순), T[0] = 첫 마디 첫 박(박 번호 0). 박 번호 b ↔ 원곡 시각 t 를 조각 직선으로 잇고, 양 끝은 가장자리 박 간격으로 늘린다. */
function bmS(T,b){const K=T.length;if(K<2)return b;if(b<=0)return T[0]+b*(T[1]-T[0]);if(b>=K-1)return T[K-1]+(b-(K-1))*(T[K-1]-T[K-2]);const i=Math.floor(b);return T[i]+(b-i)*(T[i+1]-T[i])}
function bmB(T,t){const K=T.length;if(K<2)return t;if(t<=T[0])return (t-T[0])/(T[1]-T[0]);if(t>=T[K-1])return K-1+(t-T[K-1])/(T[K-1]-T[K-2]);let lo=0,hi=K-1;while(hi-lo>1){const m=(lo+hi)>>1;if(T[m]<=t)lo=m;else hi=m}return lo+(t-T[lo])/(T[lo+1]-T[lo])}
/* 동적 계획 박 추적(Ellis 2007 방식): 온셋 세기 o(fps)와 대표 BPM. 박 간격이 대표 간격에서 벗어나는 만큼(로그 제곱) 벌점, tight 가 클수록 고정 템포에 가깝다.
   t0: 프레임 i 의 시각 = i/fps + t0. 반환: 박 시각(초) */
function trackBeats(o,fps,bpm,t0,tight){tight=tight||100;const n=o.length,P=fps*60/bpm;if(!(n>P*4))return [];let m=0;for(const v of o)m+=v;m/=n;let sd=0;for(const v of o)sd+=(v-m)*(v-m);sd=Math.sqrt(sd/n)||1;
 const f=new Float32Array(n);for(let i=0;i<n;i++)f[i]=(o[i]-m)/sd;const sc=new Float32Array(n),bp=new Int32Array(n).fill(-1),lo=Math.max(1,Math.round(P/2)),hi=Math.round(P*2);
 for(let t=0;t<n;t++){let best=-1e9,arg=-1;for(let p=t-hi;p<=t-lo;p++){if(p<0)continue;const d=Math.log((t-p)/P),v=sc[p]-tight*d*d;if(v>best){best=v;arg=p}}if(arg>=0&&best>0){sc[t]=f[t]+best;bp[t]=arg}else sc[t]=f[t]}
 let end=n-1,bv=-1e9;for(let t=Math.max(0,n-Math.round(P));t<n;t++)if(sc[t]>bv){bv=sc[t];end=t}const out=[];for(let t=end;t>=0;t=bp[t]){out.push(t/fps+(t0||0));if(bp[t]<0)break}return out.reverse()}
/* 첫 박 위상: 박마다 채보 음 크로마(초 단위 음 [시작,길이,midi,세기])를 만들고, 앞 박과 달라진 정도 + 낮은 음 시작을 4박 중 어느 자리에 모이는지로 고른다. 반환 0~3 */
function downPhase(T,notes){const K=T.length;if(K<8)return 0;const ch=Array.from({length:K},()=>new Float64Array(12)),bass=new Float64Array(K);
 for(const n of notes||[]){const s=n[0],e=n[0]+Math.max(.05,n[1]);let k=Math.max(0,Math.floor(bmB(T,s)));for(;k<K-1&&T[k]<e;k++){const ov=Math.min(e,T[k+1])-Math.max(s,T[k]);if(ov>0)ch[k][((n[2]%12)+12)%12]+=ov*(n[3]||.5)}const kb=Math.round(bmB(T,s));if(n[2]<52&&kb>=0&&kb<K&&Math.abs(bmS(T,kb)-s)<.08)bass[kb]+=n[3]||.5}
 const nov=new Float64Array(K);for(let k=1;k<K;k++){let d=0,x=0,y=0;for(let j=0;j<12;j++){d+=ch[k][j]*ch[k-1][j];x+=ch[k][j]**2;y+=ch[k-1][j]**2}nov[k]=x>0&&y>0?1-d/Math.sqrt(x*y):0}
 const bs=Math.max(...bass)||1,sc=[0,0,0,0];for(let k=0;k<K;k++)sc[k%4]+=nov[k]+.5*bass[k]/bs;let b=0;for(let j=1;j<4;j++)if(sc[j]>sc[b])b=j;return b}
/* 고정 격자와의 차이: 박 시각을 직선(고정 BPM)으로 맞춘 뒤 남는 차이(ms) — 크면 템포가 흔들리는 녹음 */
function drift(T){const K=T.length;if(K<8)return {bpm:null,p90:0,max:0};let sx=0,sy=0,sxx=0,sxy=0;for(let k=0;k<K;k++){sx+=k;sy+=T[k];sxx+=k*k;sxy+=k*T[k]}const sl=(K*sxy-sx*sy)/(K*sxx-sx*sx),ic=(sy-sl*sx)/K,d=T.map((t,k)=>Math.abs(t-(sl*k+ic))*1000);
 return {bpm:+(60/sl).toFixed(2),p90:Math.round(pctl(d,.9)),max:Math.round(Math.max(...d))}}
/* 박 간격 중앙값 → 대표 BPM, 템포 범위(20박 창 중앙값의 10·90 백분위) */
function bmStats(T){const d=[];for(let k=1;k<T.length;k++)d.push(T[k]-T[k-1]);const md=pctl(d,.5),w=[];for(let k=0;k+20<T.length;k+=10)w.push(60/((T[k+20]-T[k])/20));return {bpm:+(60/md).toFixed(1),lo:Math.round(pctl(w,.1)),hi:Math.round(pctl(w,.9))}}
/* 프레임 계열을 '일정한 템포의 시간'으로 편다: 편 시각 w = b·spbW (b=박 번호) 의 프레임이 원곡 시각 bmS(T,w/spbW) 의 프레임을 갖는다.
   get(i) 로 원래 프레임을 읽는 대신 원래 인덱스 배열을 돌려준다(호출하는 쪽이 복사). fps·t0: 프레임 i 의 시각 = i/fps + t0 */
function warpIndex(T,spbW,fps,nSrc,t0){const K=T.length,wEnd=(bmB(T,(nSrc-1)/fps+(t0||0)))*spbW,n=Math.max(1,Math.ceil(wEnd*fps)),idx=new Int32Array(n);for(let i=0;i<n;i++){const t=bmS(T,(i/fps)/spbW),j=Math.round((t-(t0||0))*fps);idx[i]=j<0?-1:j>=nSrc?-1:j}return idx}
/* 코드 짝 신호: 코드열이 2마디씩 짝지어 반복되면(같은 코드가 짝 안에서 이어짐) 박을 두 배로 셌을 가능성. shift=1 이면 짝이 홀수 마디에서 시작(첫 박을 한 마디 옮김) */
function chordPairs(ch){const n=ch.length;let w=0,wn=0,a=0,an=0;for(let i=0;i+1<n;i++){if(i%2===0){wn++;if(ch[i]===ch[i+1])w++}else{an++;if(ch[i]===ch[i+1])a++}}const W=wn?w/wn:0,A=an?a/an:0,hiv=Math.max(W,A),lov=Math.min(W,A);
 return {within:+W.toFixed(2),across:+A.toFixed(2),half:n>=12&&hiv>=.6&&lov<=.35,shift:A>W?1:0}}

/* 마디별 층(원곡 따라 쌓기): 곡 안에서 정규화한 저음 대역(bands perBar 'low' v, 0~1)으로 그 마디에 베이스·드럼이 들리는지 본다.
   기타·보컬만 있는 앞부분은 저음이 거의 없고, 베이스·드럼이 들어오면 커진다. 고음·타격 밀도는 기타 피킹에도 커서 쓰지 않는다.
   반환: 마디마다 {low, bass:bool, drums:'none'|'light'|'full'} (rows 없으면 null) */
const LAYER={bass:.6,full:.7,light:.35};
function layers(rows,bars){const r=rows&&rows.rows&&rows.rows.find(x=>x.id==='low');if(!r)return null;return Array.from({length:bars},(_,b)=>{const v=r.v[b];if(v==null)return {low:null,bass:true,drums:'full'};return {low:v,bass:v>=LAYER.bass,drums:v>=LAYER.full?'full':v>=LAYER.light?'light':'none'}})}
/* 중심 악기: 저음이 빈 마디(드럼·베이스 없는 곳)의 채보 음으로 피아노/기타(스트럼·아르페지오)를 가린다. 음 [박 시작,박 길이,midi], spb = 박 길이(초).
   빈 마디가 4개 미만이면 곡 전체 음으로 본다. 화음 묶음은 60 ms 안 시작. */
function core(notes,lay,spb){const bars=lay?lay.length:0,sparse=lay?lay.map((x,b)=>x.drums==='none'?b:-1).filter(b=>b>=0):[],use=sparse.length>=4?new Set(sparse):null;
 const N=(notes||[]).filter(n=>!use||use.has(Math.floor(n[0]/4))).sort((a,b)=>a[0]-b[0]);if(N.length<20)return {inst:null,n:N.length,bars:use?use.size:bars};
 const w=.06/(spb||.5);let cl=0,ch=0,i=0;while(i<N.length){let j=i;while(j+1<N.length&&N[j+1][0]-N[i][0]<w)j++;cl++;if(j-i+1>=3)ch++;i=j+1}
 const chordy=ch/cl,sustain=pctl(N.map(x=>x[1]*(spb||.5)),.5),low=N.filter(x=>x[2]<40).length/N.length,inst=sustain>=.4?'piano':'guitar',mode=inst==='guitar'?(chordy>=.35?'strum':'arp'):null;
 return {inst,mode,chordy:+chordy.toFixed(2),sustainSec:+sustain.toFixed(2),low:+low.toFixed(2),n:N.length,bars:use?use.size:bars}}

const api={layers,core,LAYER,profile,classify,energy,vocalGrid,meter,tempoHint,bmS,bmB,trackBeats,downPhase,drift,bmStats,warpIndex,chordPairs,KIND_KO,KIT,TH,_acf:acf};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.Arrange=api})(typeof window!=='undefined'?window:globalThis);
