/* 오선보 렌더러 (의존성 없음, 약 8KB). window.Staff 로 노출, node 에서는 module.exports.
   - layout(notes,{key,beatsPerBar,bars,clef}): [시작박,길이박,midi] 목록 → 마디별 글리프 기술자(순수 함수, DOM 없음). 높은음/낮은음자리표 자동(중앙값 53–59 는 한 옥타브 낮게 읽는 높은음자리표 treble8, 남성 음역 성악 관례), 조표(장조 12키), 임시표(조표 기준, 마디 안 유지), 쉼표 채움, 마디 넘는 음은 붙임줄, 한 박 안 8분·16분은 보 묶음
   - place(lay,{width}): 줄바꿈(시스템 나누기)과 x 좌표. svg(lay,{width,marks,labels}): SVG 문자열. render(el,lay,opts): el.innerHTML 에 넣거나 문자열 반환
   - 보 묶음 규칙(4/4, 한 가지): 8분·16분은 한 박(4칸) 안에서 묶는다. 단 한 반마디(1–2박, 3–4박)가 쉼표·붙임줄 없이 8분음표 4개로만 차 있으면 4개를 한 보로 묶는다(3박 중앙선 안 넘음). 줄기 방향은 묶음 안에서 가운데 줄에서 가장 먼 음 기준
   - 쉼표: 빈 칸을 박 정렬 규칙 안에서 가장 큰 값으로 합쳐 채운다(점쉼표 없음, 3박 중앙선 안 넘음, 빈 마디는 온쉼표). 코드 기호: layout 의 chords 옵션(마디별 [[칸,글자]])을 오선 위 줄에 그린다
   - 길이는 16분음표 단위로 반올림한다(0.25박). 4/4 기준이며 다른 박자는 숫자만 바꿔 그린다(정렬 규칙은 4/4 만 다룸) */
(function(root){
const LP=[0,2,4,5,7,9,11],SH=[3,0,4,1,5,2,6],FL=[6,2,5,1,4,0,3],KS={0:[0,''],7:[1,'#'],2:[2,'#'],9:[3,'#'],4:[4,'#'],11:[5,'#'],6:[6,'#'],5:[1,'b'],10:[2,'b'],3:[3,'b'],8:[4,'b'],1:[5,'b']};
const SSH=[38,35,39,36,33,37,34],SFL=[34,37,33,36,32,35,31];/* 높은음자리 조표 위치(오선 단계). 낮은음자리는 14 를 뺀다 */
const DUR={16:'w',12:'h',8:'h',6:'q',4:'q',3:'e',2:'e',1:'s'};
const mod=n=>((n%12)+12)%12;
function keySig(pc){pc=mod(pc);const [n,k]=KS[pc],ls=(k==='#'?SH:k==='b'?FL:[]).slice(0,n);return {pc,n,kind:k,letters:ls,steps:(k==='#'?SSH:SFL).slice(0,n)}}
/* midi → {l:글자 0–6(C=0), acc:-2..2(2=이중샤프), oct, step:오선 단계(옥타브*7+글자)}. 조 안 음은 조표대로, 조 밖 흰 건반은 제자리표.
   조 밖 검은 건반은 으뜸음 기준 도수로: ♭3·♭7 은 플랫, ♯1·♯4·♯5 는 샤프(C 장조 Eb·Bb, F 장조 F#·C#; 예전 규칙은 C 장조 ♭7 을 A#, F 장조 ♯1 을 Gb 로 적었다). sing.js SOLF·pcName 과 같은 규칙 */
function spell(m,pc,minor){const ks=keySig(pc),A=[0,0,0,0,0,0,0];ks.letters.forEach(l=>A[l]=ks.kind==='#'?1:-1);const p=mod(m);
 const mk=(l,a)=>{const o=Math.floor((m-a-LP[l])/12)-1;return {l,acc:a,oct:o,step:o*7+l}};
 const r=mod(p-pc),u7=minor&&r===8?LP.indexOf((p+11)%12):-1;/* 단조 보기: 화성단음계 올린 7음(A 단조의 G#, F#m 의 E#, C#m 의 B#)은 흰 건반이어도 샤프. 이중샤프가 되는 G#m(F##)·D#m(C##)은 흰 건반 글자 + alter 2 */
 for(let l=0;l<7;l++)if(mod(LP[l]+A[l])===p)return mk(l,A[l]);if(u7>=0)return mk(u7,1);if(minor&&r===8&&ks.kind==='#'){const d=LP.indexOf((p+10)%12);if(d>=0)return mk(d,2)}const w=LP.indexOf(p);if(w>=0)return mk(w,0);
 return r===3||r===10?mk(LP.indexOf((p+1)%12),-1):mk(LP.indexOf((p+11)%12),1)}
const NSH=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'],NFL=['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
/* 조 이름: pc = 조표를 정하는 으뜸음(장조 기준). minor 면 나란한단조 이름(A 단조 ← C). 조표 종류(#/b)대로 철자 */
function keyName(pc,minor){const ks=keySig(pc),t=minor?mod(ks.pc+9):ks.pc;return (ks.kind==='b'?NFL:NSH)[t]}
function keyLabel(pc,minor){return minor?`${keyName(pc,1)} 단조 (${keyName(pc,0)} 장조와 같은 조표)`:`${keyName(pc,0)} 장조`}
/* 덧줄 개수(위 +, 아래 -). off = 오선 단계 - 기준음 단계(맨 아래 줄 0, 맨 위 줄 8) */
const ledgerOf=off=>off>=10?Math.floor((off-8)/2):off<=-2?-Math.floor(-off/2):0;
const okAt=(u,p)=>u===16||u===12?p===0:u===8||u===6?p%8===0:u===4||u===3?p%4===0:u===2?p%2===0:true;
function split(pos,len,rest){const set=rest?[16,8,4,2,1]:[16,12,8,6,4,3,2,1],r=[];while(len>0){const u=set.find(x=>x<=len&&okAt(x,pos));r.push(u);pos+=u;len-=u}return r}
/* 한 마디 items 에 보 묶음·줄기 방향을 정한다(순수 함수). 규칙은 파일 머리 주석 참고. bi = 마디 번호(보 id 용) */
const en=x=>x.tr?x.pos+x.tr.n*4/3:x.pos+x.u;/* 항목 끝 칸(셋잇단 항목은 한 칸 4/3) */
function beamGroups(items,mid,bi){const runs=[];let r=[];
 for(const it of items){const bm=it.k==='n'&&it.u<4;if(bm&&(!r.length||Math.abs(en(r[r.length-1])-it.pos)<.01))r.push(it);else{if(r.length)runs.push(r);r=bm?[it]:[]}}if(r.length)runs.push(r);
 const out=[];for(const run of runs){const bt=[];for(const it of run){const k=Math.floor(it.pos/4);if(bt.length&&bt[bt.length-1].k===k)bt[bt.length-1].g.push(it);else bt.push({k,g:[it]})}
  for(let i=0;i<bt.length;i++){const a=bt[i],b=bt[i+1],e8=x=>x.g.length===2&&x.g.every(t=>t.u===2&&!t.tr);
   if(b&&a.k%2===0&&b.k===a.k+1&&e8(a)&&e8(b)){out.push(a.g.concat(b.g));i++}else out.push(a.g)}}
 for(const g of out){if(g.length<2)continue;const id=bi*100+g[0].pos;
  /* MusicXML <beam> 표시(보 1단 begin/continue/end, 16분은 2단·갈고리). 보 그리기와 같은 묶음에서 나옴 */
  g.forEach((x,j)=>{x.bm=[[1,j===0?'begin':j===g.length-1?'end':'continue']]});
  for(let j=0;j<g.length;){if(g[j].u!==1){j++;continue}let e=j;while(e+1<g.length&&g[e+1].u===1)e++;
   if(e>j)for(let t=j;t<=e;t++)g[t].bm.push([2,t===j?'begin':t===e?'end':'continue']);else g[j].bm.push([2,j<g.length-1?'forward hook':'backward hook']);j=e+1}
  let far=null;for(const x of g){const d=x.step-mid;if(far===null||Math.abs(d)>Math.abs(far))far=d}for(const x of g){x.beam=id;x.dir=far>=0?'d':'u'}}
 for(const it of items)if(it.k==='n'&&it.beam<0)it.dir=it.step>=mid?'d':'u';
 return out.filter(g=>g.length>=2)}
const chordsOf=c=>(Array.isArray(c)?c:c?[[0,c]]:[]).filter(x=>x&&x[1]!=null&&x[1]!=='').map(x=>({pos:Math.max(0,Math.min(15,x[0]|0)),label:String(x[1])}));
/* 셋잇단 격자: o.trip = 셋잇단으로 맞출 박 번호 목록(곡 전체 박, 창이면 o.beat0 = 이 악보 첫 박의 곡 박 번호). 비어 있으면 예전과 똑같이 16분 격자.
   내부 칸은 1/12 박(16분 = 3칸, 셋잇단 8분 = 4칸). 셋잇단 박의 항목은 tr:{b:마디 안 박,n:칸 수 1·2}, pos 는 16분 단위 소수(4/3 간격) */
function layout(notes,o={}){const bpb=o.beatsPerBar||4,U=bpb*4,U12=bpb*12,ks=keySig(o.key||0),ord=notes.map((_,i)=>i).sort((x,y)=>notes[x][0]-notes[y][0]),q=[];let pe=0;
 const trip=new Set(o.trip||[]),b0=o.beat0||0,hasT=trip.size>0,isT=bt=>hasT&&trip.has(b0+bt);
 const qp=t=>{if(!hasT)return Math.round(t*4)*3;const b=Math.floor(t+1e-9),f=t-b;return b*12+(isT(b)?Math.round(f*3)*4:Math.round(f*4)*3)};
 for(const i of ord){const n=notes[i],a=Math.max(qp(n[0]),pe),b=Math.max(qp(n[0]+n[1]),a+(isT(Math.floor(a/12))?4:3));q.push({i,a,b,m:n[2]});pe=b}
 const ps=notes.map(n=>n[2]).sort((a,b)=>a-b),med=ps.length?ps[ps.length>>1]:67,clef=o.clef||(med>=60?'treble':med>=53?'treble8':'bass'),bstep=clef==='bass'?18:clef==='treble8'?23:30,mid=bstep+4,nb=o.bars||Math.max(1,Math.ceil(pe/U12)),bars=[];
 const R3=v=>Math.round(v*1000)/1000;
 /* 12분의 1 박 구간 [a,z) 를 "직선 조각"(16분 격자)과 "셋잇단 박 조각"으로 나눈다(bb = 이 마디 첫 박의 레이아웃 박 번호) */
 const chunks=(a,z,bb)=>{const r=[];let p=a;while(p<z){const bt=Math.floor(p/12);if(isT(bb+bt)){const e=Math.min(z,(bt+1)*12);r.push({a:p,z:e,t:bt});p=e}else{let e=z;for(let k=bt+1;k*12<z;k++)if(isT(bb+k)){e=k*12;break}r.push({a:p,z:e,t:-1});p=e}}return r};
 /* 조각 → 항목 설계도 [{u,pos,tr?}]. rest 면 빈 칸 채우기(셋잇단 박 안의 틈은 1칸 8분쉼표·2칸 4분쉼표, 3칸이면 보통 4분쉼표) */
 const units=(a,z,bb,rest)=>{const o2=[];for(const c of chunks(a,z,bb)){if(c.t<0){let p=c.a/3;for(const u of split(c.a/3,(c.z-c.a)/3,rest)){o2.push({u,pos:p});p+=u}}
   else{const n=(c.z-c.a)/4;if(n>=3)o2.push({u:4,pos:c.t*4});else o2.push({u:n===2?4:2,pos:R3(c.a/3),tr:{b:c.t,n}})}}return o2};
 for(let b=0;b<nb;b++){const s0=b*U12,s1=s0+U12,bb=b*bpb,items=[],sg=[];for(const e of q)if(e.b>s0&&e.a<s1)sg.push({e,a:Math.max(e.a,s0)-s0,z:Math.min(e.b,s1)-s0,tp:e.a<s0,tn:e.b>s1});
  const fill=(a,z)=>{for(const x of units(a,z,bb,true))items.push({k:'r',pos:x.pos,u:x.u,dur:DUR[x.u],dots:0,tr:x.tr})};let cur=0;
  for(const s of sg){if(s.a>cur)fill(cur,s.a);const us=units(s.a,s.z,bb,false);const sp=spell(s.e.m,ks.pc,o.minor);
   us.forEach((x,j)=>{const u=x.u;items.push({k:'n',i:s.e.i,pos:x.pos,u,dur:DUR[u],dots:u===12||u===6||u===3?1:0,midi:s.e.m,step:sp.step,l:sp.l,oct:sp.oct,acc0:sp.acc,acc:'',dir:'u',beam:-1,tiePrev:j?true:s.tp,tieNext:j<us.length-1?true:s.tn,tr:x.tr})});cur=s.z}
  if(cur<U12)fill(cur,U12);
  /* 8va/8vb 표시(옵션): 한 마디에 덧줄 5개 이상인 음이 있으면 그 마디의 음 전체를 한 옥타브 옮겨 그리고 괄호를 붙인다(위쪽 우선, 위아래 다 넘치면 위쪽만) */
  let ott=null;if(o.ottava){let mx=0,mn=0;for(const it of items)if(it.k==='n'){const L=ledgerOf(it.step-bstep);mx=Math.max(mx,L);mn=Math.min(mn,L)}
   ott=mx>4?'8va':mn<-4?'8vb':null;if(ott)for(const it of items)if(it.k==='n'){const d=ott==='8va'?-7:7;it.step+=d;it.oct+=d/7}}
  const A=[0,0,0,0,0,0,0];ks.letters.forEach(l=>A[l]=ks.kind==='#'?1:-1);const st={};
  for(const it of items){if(it.k!=='n')continue;const key=it.l+':'+it.oct,c=key in st?st[key]:A[it.l];if(it.acc0!==c&&!it.tiePrev)it.acc=it.acc0===2?'x':it.acc0===1?'#':it.acc0===-1?'b':'n';st[key]=it.acc0}
  beamGroups(items,mid,bars.length);
  const tg={};items.forEach((it,i)=>{if(it.tr)(tg[it.tr.b]=tg[it.tr.b]||[]).push(i)});
  const tups=Object.keys(tg).map(k=>{const ix=tg[k];items[ix[0]].tup='start';items[ix[ix.length-1]].tup='stop';return {beat:+k,from:ix[0],to:ix[ix.length-1]}});
  bars.push({items,ott,tups,chords:chordsOf(o.chords&&o.chords[b])})}
 return {clef,bstep,mid,key:ks,minor:!!o.minor,keyLabel:keyLabel(ks.pc,!!o.minor),bpb,ts:{n:bpb,d:4},U,bars,count:notes.length}}
const CW=it=>(it.acc?9:0)+12+it.u*4.5;
/* 코드 기호의 x: 그 칸에서 시작하는 항목의 머리 왼쪽(임시표가 있으면 그 왼쪽). 쉼표 안쪽(예: 통쉼표 마디의 3박)이면 항목과 다음 항목(또는 마디 끝) 사이를 칸 비율로 나눈다 */
function chordX(cs,its,bx,bw){const R=v=>Math.round(v*10)/10;return cs.map(c=>{let j=-1;for(let i=0;i<its.length;i++)if(its[i].pos<=c.pos)j=i;
  if(j<0)return {...c,x:R(bx+6)};const it=its[j],left=it.acc?it.ax-2:it.x-7;if(it.pos===c.pos)return {...c,x:R(Math.max(bx+3,left))};
  const nx=its[j+1]?its[j+1].x-7:bx+bw-6;return {...c,x:R(Math.max(bx+3,left+(nx-left)*(c.pos-it.pos)/it.u))}})}
/* 한 줄(system)의 코드 기호 행: 글자 폭을 어림해 겹치면 글자를 줄이고(최소 10px), 그래도 겹치면 뒤 기호를 오른쪽으로 민다 */
function chordRow(sys){const cs=sys.bars.flatMap(b=>b.chords||[]);if(!cs.length)return [];
 const wd=(c,fs)=>c.label.length*fs*.62;let fs=13;const bad=f=>cs.some((c,i)=>i&&cs[i].x-cs[i-1].x<wd(cs[i-1],f)+4);while(fs>10&&bad(fs))fs--;
 const out=[];let end=-1e9;for(const c of cs){const x=Math.max(c.x,end);out.push({x:Math.round(x*10)/10,label:c.label,pos:c.pos,fs});end=x+wd(c,fs)+4}return out}
function place(lay,o={}){const W=o.width||640,M=6,hd=f=>30+lay.key.n*7+(f?18:0)+8,nat=lay.bars.map(b=>16+b.items.reduce((a,x)=>a+CW(x),0)),sys=[];let i=0;
 while(i<nat.length){const first=!sys.length,h=hd(first),av=W-2*M-h;let j=i,t=0;while(j<nat.length&&(j===i||t+nat[j]<=av)){t+=nat[j];j++}
  const last=j>=nat.length,f=Math.min(last?1.25:1.7,Math.max(.01,av/t)),bs=[];let x=M+h;
  for(let b=i;b<j;b++){let c=8,its=[];for(const it of lay.bars[b].items){const aw=it.acc?9:0;its.push({...it,x:Math.round((x+(c+aw+6)*f)*10)/10,ax:Math.round((x+(c+4)*f)*10)/10});c+=CW(it)}
   const bw=Math.round(nat[b]*f*10)/10,bx=Math.round(x*10)/10;
   bs.push({b,x:bx,w:bw,items:its,chords:chordX(lay.bars[b].chords||[],its,bx,bw)});x+=nat[b]*f}
  sys.push({first,x0:M,hdr:h,x1:Math.round(x*10)/10,bars:bs});i=j}
 return {W,systems:sys}}
/* 글리프: 임시표·쉼표·자리표(선으로만 그린 모양, 글꼴 의존 없음). 좌표는 오선 간격 8 기준 */
const ACC={'x':'<path d="M-4.2-4.2L4.2 4.2M-4.2 4.2L4.2-4.2" class="st-t"/><path d="M-4.6-4.6h2v2h-2zM2.6-4.6h2v2h-2zM-4.6 2.6h2v2h-2zM2.6 2.6h2v2h-2z" class="st-f"/>','#':'<path d="M-2.2-8V7M2.2-7V8" class="st-s"/><path d="M-4.5-1.5L4.5-4.5M-4.5 4.5L4.5 1.5" class="st-t"/>','b':'<path d="M-2.5-12V4.5M-2.5 4.5C6 0 5-6-2.5-2" class="st-s"/>','n':'<path d="M-2.5-8V3.5M2.5-3.5V8M-2.5-2L2.5-4M-2.5 4L2.5 2" class="st-s"/>'};
const TREB='M-5 20C-6 26 3 28 3 20C3 10 1-10 1-20C0-28 1-38 4-46C9-40 9-30 1-16C-8-12-10-2-8 3C-5 9 5 10 8 5C11 0 7-7 1-7C-3-7-5-3-3 0',BASS='M-9-2C-4-12 9-9 9 2C9 12-2 20-14 25';
const RST={w:'<rect x="-5" y="0" width="10" height="4" class="st-f"/>',h:'<rect x="-5" y="-4" width="10" height="4" class="st-f"/>',q:'<path d="M-2-11L2.5-5.5L-2-1.5L2.5 3.5C-1 3-3 5-1 8" class="st-s"/>',e:'<circle cx="-2" cy="-3" r="1.8" class="st-f"/><path d="M-.5-3C1-3 2-4 3-6L-1.5 6" class="st-s"/>',s:'<circle cx="-2" cy="-3" r="1.8" class="st-f"/><circle cx="-3" cy="2" r="1.8" class="st-f"/><path d="M-.5-3C1-3 2-4 3-6L-2.5 9" class="st-s"/>'};
const CSS='.st-l{stroke:var(--text-muted,#666);stroke-width:1;fill:none}.st-s{stroke:currentColor;fill:none;stroke-width:1.2;stroke-linecap:round}.st-t{stroke:currentColor;fill:none;stroke-width:2}.st-f{fill:currentColor;stroke:none}.st-o{fill:none;stroke:currentColor;stroke-width:1.7}.st-g{color:var(--text,#111)}.st-g.ok{color:var(--ok,#1d7a42)}.st-g.bad{color:var(--warn,#a15c08)}.st-g.none{color:var(--text-muted,#666)}.st-g.cur{color:var(--accent,#0b6bcb)}.st-c{fill:var(--accent,#0b6bcb);opacity:.14}.st-x{font:11px "JetBrains Mono",monospace;fill:var(--text-muted,#666);text-anchor:middle}.st-ch{font:700 13px "JetBrains Mono",monospace;fill:var(--text,#111);text-anchor:start}.st-ln{font:700 9px "JetBrains Mono",monospace;fill:var(--accent,#0b6bcb)}.st-8{font:italic 700 12px sans-serif;fill:var(--text,#111)}.st-ob{fill:none;stroke:var(--text,#111);stroke-width:1;stroke-dasharray:3 2}.st-v{font:700 12px sans-serif;text-anchor:middle;fill:currentColor}.st-n{font:700 17px sans-serif;text-anchor:middle;fill:var(--text,#111)}.st-tp{font:italic 700 12px sans-serif;text-anchor:middle;fill:var(--text,#111)}';
const esc=t=>String(t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const VG={ok:'✓',hi:'↑',lo:'↓',oct:'8',none:'–'};
function svg(lay,o={}){const pl=place(lay,o),mk=o.marks||{},lb=o.labels,hasV=!!(mk.v&&mk.v.length),yv=mk.v||[],P=[],r1=x=>Math.round(x*10)/10;let Y=0,nh=0;const BR=[];
 const nbar=lay.bars.length;lay.bars.forEach(b=>b.items.forEach(it=>{if(it.k==='n'&&!it.tiePrev)nh++}));
 for(const s of pl.systems){const its=s.bars.flatMap(b=>b.items).filter(x=>x.k==='n');let te=18,be=lay.clef==='treble8'?26:14;
  for(const n of its){const off=n.step-lay.bstep;te=Math.max(te,n.dir==='u'?off*4+28-32:off*4+6-32);be=Math.max(be,n.dir==='d'?-off*4+28:-off*4+6)}
  const oa=s.bars.some(b=>lay.bars[b.b].ott==='8va'),ob=s.bars.some(b=>lay.bars[b.b].ott==='8vb');if(oa)te+=14;if(ob)be+=14;if(s.bars.some(b=>(lay.bars[b.b].tups||[]).length))te+=18;/* 셋잇단 괄호 자리 */
  const crow=chordRow(s),CZ=crow.length?18:0,Y0=Y;Y+=CZ;const yb=Y+te+8+32,y=st=>yb-(st-lay.bstep)*4,top=yb-32,x1=s.x1;let g='';
  g+=`<path class="st-l" d="${[0,1,2,3,4].map(i=>`M${s.x0} ${yb-i*8}H${x1}`).join('')}M${s.x0} ${top}V${yb}"/>`;
  const cv=lay.clef==='bass'?14:lay.clef==='treble8'?7:0,gy=lay.clef==='bass'?y(24):y(32-cv);g+=lay.clef==='bass'?`<g transform="translate(${s.x0+16} ${gy}) scale(.8)"><path d="${BASS}" class="st-s" style="stroke-width:2.6"/><circle cx="-8" cy="0" r="3.6" class="st-f"/><circle cx="14" cy="-5" r="1.8" class="st-f"/><circle cx="14" cy="5" r="1.8" class="st-f"/></g>`:`<g transform="translate(${s.x0+15} ${gy}) scale(.8)"><path d="${TREB}" class="st-s" style="stroke-width:2.4"/></g>${lay.clef==='treble8'?`<text class="st-n" x="${s.x0+12}" y="${yb+22}" style="font-size:10px">8</text>`:''}`;
  lay.key.steps.forEach((st,k)=>{g+=`<g class="st-g" transform="translate(${s.x0+32+k*7} ${y(st-cv)}) scale(.85)">${ACC[lay.key.kind]}</g>`});
  if(s.first){const tx=s.x0+32+lay.key.n*7+9;g+=`<g class="st-ts" data-ts="${lay.ts.n}/${lay.ts.d}"><text class="st-n" x="${tx}" y="${yb-20}">${lay.ts.n}</text><text class="st-n" x="${tx}" y="${yb-4}">${lay.ts.d}</text></g>`}
  for(const c of crow)g+=`<text class="st-ch" x="${c.x}" y="${Y0+13}" data-pos="${c.pos}" style="font-size:${c.fs}px">${esc(c.label)}</text>`;
  const beams={};
  for(const b of s.bars){for(const it of b.items){const hx=it.x;
   if(it.k==='r'){g+=it.dur==='w'?`<g class="st-g" transform="translate(${r1(b.x+b.w/2)} ${yb-24})">${RST.w}</g>`:`<g class="st-g" transform="translate(${hx} ${yb-16})">${RST[it.dur]}</g>`;continue}
   const cy=y(it.step),off=it.step-lay.bstep,cls=['st-g'],ci=mk.cur===it.i;const v=yv[it.i];if(v)cls.push(v==='ok'?'ok':v==='none'?'none':'bad');if(ci)cls.push('cur');
   if(ci)g+=`<rect class="st-c" x="${r1(hx-12)}" y="${top-6}" width="24" height="${yb-top+12}" rx="4"/>`;
   let e='';for(let L=-2;L>=off-.5;L-=2)e+=`M${r1(hx-9)} ${yb-L*4}H${r1(hx+9)}`;for(let L=10;L<=off+.5;L+=2)e+=`M${r1(hx-9)} ${yb-L*4}H${r1(hx+9)}`;if(e)g+=`<path class="st-l" d="${e}"/>`;
   if(o.ledgerNums){const L=ledgerOf(off);if(Math.abs(L)>=2)for(let k=1;k<=Math.abs(L);k++){const ly=yb-(L>0?8+2*k:-2*k)*4;g+=`<text class="st-ln" x="${r1(hx+12)}" y="${r1(ly+3)}" data-n="${k}">${k}</text>`}}
   let n=`<ellipse cx="${hx}" cy="${cy}" rx="${it.dur==='w'?6.2:5.2}" ry="3.8" transform="rotate(-20 ${hx} ${cy})" class="${it.dur==='w'||it.dur==='h'?'st-o':'st-f'}"/>`;
   if(it.acc)n+=`<g transform="translate(${it.ax} ${cy}) scale(.85)">${ACC[it.acc]}</g>`;
   if(it.dots)n+=`<circle cx="${hx+9}" cy="${off%2?cy:cy-4}" r="1.5" class="st-f"/>`;
   const up=it.dir==='u',sx=up?hx+4.9:hx-4.9;const tip=up?Math.min(cy-28,y(lay.mid)):Math.max(cy+28,y(lay.mid));
   if(it.beam>=0){(beams[it.beam]=beams[it.beam]||{up,m:[]}).m.push({it,sx,cy,hx})}
   else if(it.dur!=='w'){n+=`<path class="st-s" d="M${r1(sx)} ${r1(cy)}V${r1(tip)}"/>`;if(it.u<4)for(let k=0;k<(it.u===1?2:1);k++){const d=up?1:-1,t=tip+(up?k*6:-k*6);n+=`<path class="st-s" style="stroke-width:1.8" d="M${r1(sx)} ${r1(t)}C${r1(sx)} ${r1(t+d*8)} ${r1(sx+9)} ${r1(t+d*10)} ${r1(sx+7)} ${r1(t+d*20)}"/>`}}
   if(it.tieNext){const nx=nextX(s,b,it),dn=!up||it.dur==='w'?1:-1,x2=nx==null?hx+16:nx;n+=`<path class="st-s" d="M${r1(hx+2)} ${r1(cy+dn*5)}Q${r1((hx+x2)/2)} ${r1(cy+dn*12)} ${r1(x2-2)} ${r1(cy+dn*5)}"/>`}
   g+=`<g class="${cls.join(' ')}" data-i="${it.i}">${n}</g>`;
   if(lb&&lb[it.i]!=null&&!it.tiePrev)g+=`<text class="st-x" x="${hx}" y="${yb+be+12}">${lb[it.i]}</text>`;
   if(hasV&&yv[it.i]&&!it.tiePrev)g+=`<text class="st-v st-g ${yv[it.i]==='ok'?'ok':yv[it.i]==='none'?'none':'bad'}" x="${hx}" y="${yb+be+(lb?26:12)}">${VG[yv[it.i]]||''}</text>`}
   for(const tp of (lay.bars[b.b].tups||[])){const a0=b.items[tp.from],z0=b.items[tp.to],ns=b.items.slice(tp.from,tp.to+1).filter(x=>x.k==='n');if(!a0||!z0)continue;
    let yy=top-8;for(const x of ns){const cy=y(x.step);yy=Math.min(yy,(x.dir==='u'?Math.min(cy-28,y(lay.mid)):cy-6)-8)}
    const xa=r1(a0.x-6),xz=r1(z0.x+(z0.dir==='u'?9:6)),xm=r1((xa+xz)/2);
    g+=`<g class="st-tup st-g" data-beat="${tp.beat}" data-n="3"><path class="st-s" d="M${xa} ${r1(yy+5)}V${r1(yy)}H${r1(xm-7)}M${r1(xm+7)} ${r1(yy)}H${xz}V${r1(yy+5)}"/><text class="st-tp" x="${xm}" y="${r1(yy+4)}">3</text></g>`}
   const ob2=lay.bars[b.b].ott;if(ob2){const ns=b.items.filter(x=>x.k==='n');if(ns.length){const hy=ob2==='8va'?Math.min(...ns.map(x=>y(x.step))):Math.max(...ns.map(x=>y(x.step))),by0=ob2==='8va'?Math.min(top-12,hy-14):Math.max(yb+12,hy+14),x0=r1(ns[0].x-8),x1=r1(b.x+b.w-4),dy=ob2==='8va'?5:-5;g+=`<g class="st-ot" data-ott="${ob2}"><text class="st-8" x="${x0}" y="${r1(by0+4)}">${ob2}</text><path class="st-ob" d="M${r1(x0+22)} ${by0}H${x1}V${r1(by0+dy)}"/></g>`}}
   const bx=r1(b.x+b.w);g+=s===pl.systems[pl.systems.length-1]&&b===s.bars[s.bars.length-1]?`<path class="st-s" style="color:var(--text,#111)" d="M${bx-4} ${top}V${yb}"/><path class="st-t" style="color:var(--text,#111)" d="M${bx} ${top}V${yb}"/>`:`<path class="st-s" style="color:var(--text,#111)" d="M${bx} ${top}V${yb}"/>`}
  for(const k in beams){const B=beams[k],up=B.up,ys=B.m.map(m=>up?m.cy-28:m.cy+28),by=up?Math.min(...ys):Math.max(...ys),a=B.m[0],z=B.m[B.m.length-1],th=up?4:-4;let q='';
   for(const m of B.m)q+=`M${r1(m.sx)} ${r1(m.cy)}V${r1(by)}`;
   g+=`<path class="st-s" style="color:var(--text,#111)" d="${q}"/><path class="st-t" style="color:var(--text,#111);stroke-width:4" d="M${r1(a.sx-.6)} ${r1(by+th/2)}H${r1(z.sx+.6)}"/>`;
   B.m.forEach((m,j)=>{if(m.it.u!==1)return;const nx=B.m[j+1],pv=B.m[j-1];let xa=m.sx,xb;if(nx&&nx.it.u===1)xb=nx.sx;else if(pv&&pv.it.u===1)return;else xb=nx?m.sx+7:m.sx-7;
    g+=`<path class="st-t" style="color:var(--text,#111);stroke-width:3" d="M${r1(Math.min(xa,xb))} ${r1(by+(up?6.5:-6.5))}H${r1(Math.max(xa,xb))}"/>`})}
  {const y1=yb+be+(lb?16:0)+(hasV?16:0),si=pl.systems.indexOf(s);for(const b of s.bars)BR.push({b:b.b,sys:si,x:b.x,w:b.w,y:r1(Y0),h:r1(y1-Y0)})}
  P.push(`<g>${g}</g>`);Y=yb+be+(lb?16:0)+(hasV?16:0)+4}
 const H=Math.ceil(Y)+4,lab=o.label||`오선보: ${nbar}마디, 음 ${lay.count}개`;if(o.out){o.out.bars=BR;o.out.W=pl.W;o.out.H=H}
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${pl.W} ${H}" width="100%" role="img" aria-label="${lab}" data-notes="${nh}" style="display:block;max-width:${pl.W}px"><style>${CSS}</style>${P.join('')}</svg>`}
function nextX(s,b,it){const a=b.items,i=a.indexOf(it);for(let j=i+1;j<a.length;j++)if(a[j].k==='n'&&a[j].i===it.i)return a[j].x;const bi=s.bars.indexOf(b),nb=s.bars[bi+1];if(nb)for(const x of nb.items)if(x.k==='n'&&x.i===it.i)return x.x;return null}
function render(el,lay,o){const h=svg(lay,o);if(el){el.innerHTML=h;return h}return h}
/* ---------- 큰보표(건반): 같은 시작(±1 칸)의 음을 화음으로 묶고 중앙 도(60)에서 두 손으로 가른다. 한 손에 겹친 음은 한 줄기(화음)로 그린다.
   hands(notes) → {t:[{a,b,ms}],b:[…]} (칸 단위 a,b, ms=오름차순 midi). 손 가르기: 60 이상 오른손(높은음), 미만 왼손(낮은음). 58–61 은 그 손의 직전 음에 더 가까우면 건너편 손이 가져갈 수 있다(2도 이내 교차, 덧줄 줄이기).
   한 화음 길이는 가장 긴 음(다음 화음 시작에서 자름). grand(notes,o) → 마디별 {t,b} 항목(화음 항목은 k:'n', notes[] 오름차순, fl=2도 어긋남 머리, col=임시표 열). svgGrand(lay,{width}) */
function hands(notes){const q=notes.map(n=>{const a=Math.round(n[0]*4);return {a,s:n[0],b:Math.max(Math.round((n[0]+n[1])*4),a+1),m:n[2]}}).sort((x,y)=>x.a-y.a||x.m-y.m),g=[];
 for(const e of q){const l=g[g.length-1];if(l&&(e.a===l.a||Math.abs(e.s-l.s)<.06))l.ns.push(e);else g.push({a:e.a,s:e.s,ns:[e]})}
 const T=[],B=[];let lt=null,lb=null;
 for(const x of g){let t=[],b=[];
  for(const e of x.ns){const m=e.m;let h=m>=60?'t':'b';
   if(m>=58&&m<=61){const al=h==='t'?'b':'t',la=al==='t'?lt:lb,ld=h==='t'?lt:lb,da=la==null?1e9:Math.abs(la-m),dd=ld==null?1e9:Math.abs(ld-m);if(da<dd)h=al}
   (h==='t'?t:b).push(e)}
  if(t.length&&b.length&&Math.max(...b.map(e=>e.m))>Math.min(...t.map(e=>e.m))){t=x.ns.filter(e=>e.m>=60);b=x.ns.filter(e=>e.m<60)}/* 손끼리 음이 뒤바뀌면 기본 가르기로 되돌림 */
  const mk=a=>({a:x.a,b:Math.max(...a.map(e=>e.b)),ms:[...new Set(a.map(e=>e.m))].sort((p,r)=>p-r)});
  if(t.length){const c=mk(t);T.push(c);lt=c.ms[0]}if(b.length){const c=mk(b);B.push(c);lb=c.ms[c.ms.length-1]}}
 for(const L of [T,B])for(let i=0;i<L.length-1;i++)L[i].b=Math.max(L[i].a+1,Math.min(L[i].b,L[i+1].a));
 return {t:T,b:B}}
const GST={t:{bs:30,mid:34,clef:'treble'},b:{bs:18,mid:22,clef:'bass'}};
function gFlips(it){const ns=it.notes,up=it.dir==='u';ns.forEach(n=>{n.fl=false});
 if(up){for(let i=1;i<ns.length;i++)if(ns[i].step-ns[i-1].step<=1&&!ns[i-1].fl)ns[i].fl=true}else for(let i=ns.length-2;i>=0;i--)if(ns[i+1].step-ns[i].step<=1&&!ns[i+1].fl)ns[i].fl=true;
 it.fl=ns.some(n=>n.fl);const ls=[];ns.filter(n=>n.acc).sort((a,b)=>b.step-a.step).forEach(n=>{let j=ls.findIndex(s=>s-n.step>=6);if(j<0){j=ls.length;ls.push(0)}ls[j]=n.step;n.col=j});it.ac=ls.length}
function gBars(gs,o,ks,nb,U,k){const {bs,mid}=GST[k],per=Array.from({length:nb},()=>[]);
 gs.forEach((e,i)=>{for(let b=Math.floor(e.a/U);b<nb&&b*U<e.b;b++)if(b>=0)per[b].push({e,i,a:Math.max(e.a,b*U)-b*U,z:Math.min(e.b,(b+1)*U)-b*U,tp:e.a<b*U,tn:e.b>(b+1)*U})});
 return per.map((sg,bi)=>{const items=[];let cur=0;const fill=(a,z)=>{let p=a;for(const u of split(a,z-a,true)){items.push({k:'r',pos:p,u,dur:DUR[u],dots:0});p+=u}};
  for(const s of sg){if(s.a>cur)fill(cur,s.a);const us=split(s.a,s.z-s.a,false);let p=s.a;
   const base=s.e.ms.map(m=>{const sp=spell(m,ks.pc,o.minor);return {midi:m,step:sp.step,l:sp.l,oct:sp.oct,acc0:sp.acc,acc:''}}).sort((x,y)=>x.step-y.step||x.midi-y.midi),far=base.reduce((a,n)=>Math.abs(n.step-mid)>Math.abs(a.step-mid)?n:a,base[0]);
   us.forEach((u,j)=>{items.push({k:'n',i:s.i,pos:p,u,dur:DUR[u],dots:u===12||u===6||u===3?1:0,notes:base.map(n=>({...n})),midi:base[0].midi,step:far.step,dir:'u',beam:-1,tiePrev:j?true:s.tp,tieNext:j<us.length-1?true:s.tn});p+=u});cur=s.z}
  if(cur<U)fill(cur,U);
  const A=[0,0,0,0,0,0,0];ks.letters.forEach(l=>A[l]=ks.kind==='#'?1:-1);const st={};
  for(const it of items){if(it.k!=='n')continue;for(const n of it.notes){const key=n.l+':'+n.oct,c=key in st?st[key]:A[n.l];if(n.acc0!==c&&!it.tiePrev)n.acc=n.acc0===2?'x':n.acc0===1?'#':n.acc0===-1?'b':'n';st[key]=n.acc0}}
  beamGroups(items,mid,bi);for(const it of items)if(it.k==='n')gFlips(it);return items})}
function grand(notes,o={}){const bpb=o.beatsPerBar||4,U=bpb*4,ks=keySig(o.key||0),h=hands(notes),end=Math.max(0,...h.t.map(e=>e.b),...h.b.map(e=>e.b)),nb=o.bars||Math.max(1,Math.ceil(end/U)),T=gBars(h.t,o,ks,nb,U,'t'),B=gBars(h.b,o,ks,nb,U,'b');
 return {grand:true,key:ks,minor:!!o.minor,keyLabel:keyLabel(ks.pc,!!o.minor),bpb,ts:{n:bpb,d:4},U,count:notes.length,hands:{t:h.t.length,b:h.b.length},bars:T.map((t,b)=>({t,b:B[b],chords:chordsOf(o.chords&&o.chords[b])}))}}
const GCW=it=>12+it.u*4.5+(it.ac?it.ac*9:0)+(it.fl?8:0);
function placeGrand(lay,o={}){const W=o.width||640,M=16,hd=f=>30+lay.key.n*7+(f?18:0)+8,pre=lay.bars.map(b=>{const m=new Map();for(const k of ['t','b'])for(const it of b[k]){const w=it.k==='n'?GCW(it):12+it.u*4.5,c=m.get(it.pos)||{pos:it.pos,w:0,ac:0,u:0,fl:0};c.w=Math.max(c.w,w);c.ac=Math.max(c.ac,it.ac||0);c.u=Math.max(c.u,it.u);m.set(it.pos,c)}
  const cols=[...m.values()].sort((a,b)=>a.pos-b.pos);return {cols,nat:16+cols.reduce((a,c)=>a+c.w,0)}}),sys=[];let i=0;
 while(i<pre.length){const first=!sys.length,h=hd(first),av=W-2*M-h;let j=i,t=0;while(j<pre.length&&(j===i||t+pre[j].nat<=av)){t+=pre[j].nat;j++}
  const last=j>=pre.length,f=Math.min(last?1.25:1.7,Math.max(.01,av/t)),bs=[];let x=M+h;
  for(let b=i;b<j;b++){let c=8;const cx=new Map(),cols=[];for(const cl of pre[b].cols){const aw=cl.ac*9,hx=Math.round((x+(c+aw+6)*f)*10)/10;const ax=Math.round((hx-11-(cl.ac-1)*9)*10)/10;cx.set(cl.pos,hx);cols.push({pos:cl.pos,u:cl.u,x:hx,ax,acc:cl.ac>0});c+=cl.w}
   const bw=Math.round(pre[b].nat*f*10)/10,bx=Math.round(x*10)/10,mv=its=>its.map(it=>({...it,x:cx.get(it.pos)}));
   bs.push({b,x:bx,w:bw,cols,t:mv(lay.bars[b].t),b2:mv(lay.bars[b].b),chords:chordX(lay.bars[b].chords||[],cols,bx,bw)});x+=pre[b].nat*f}
  sys.push({first,x0:M,hdr:h,x1:Math.round(x*10)/10,bars:bs});i=j}
 return {W,systems:sys}}
function svgGrand(lay,o={}){const pl=placeGrand(lay,o),P=[],r1=x=>Math.round(x*10)/10;let Y=0,nh=0;const BR=[];const nbar=lay.bars.length;
 lay.bars.forEach(b=>['t','b'].forEach(k=>b[k].forEach(it=>{if(it.k==='n'&&!it.tiePrev)nh+=it.notes.length})));
 for(const s of pl.systems){const bk=b=>({t:b.t,b:b.b2}),ext=k=>{let te=18,be=14;for(const b of s.bars)for(const it of bk(b)[k]){if(it.k!=='n')continue;const hi=it.notes[it.notes.length-1].step-GST[k].bs,lo=it.notes[0].step-GST[k].bs;te=Math.max(te,it.dir==='u'?hi*4+28-32:hi*4+6-32);be=Math.max(be,it.dir==='d'?-lo*4+28:-lo*4+6)}return [te,be]};
  const [tet,bet]=ext('t'),[teb,beb]=ext('b'),crow=chordRow(s),CZ=crow.length?18:0,Y0=Y;Y+=CZ;const ybs={t:Y+tet+8+32};ybs.b=ybs.t+bet+teb+8+32;const topT=ybs.t-32,x0=s.x0,x1=s.x1;let g='';
  for(const k of ['t','b']){const yb=ybs[k],y=st=>yb-(st-GST[k].bs)*4,cv=k==='b'?14:0;let q=`<path class="st-l" d="${[0,1,2,3,4].map(i=>`M${x0} ${yb-i*8}H${x1}`).join('')}"/>`;
   q+=k==='b'?`<g transform="translate(${x0+16} ${y(24)}) scale(.8)"><path d="${BASS}" class="st-s" style="stroke-width:2.6"/><circle cx="-8" cy="0" r="3.6" class="st-f"/><circle cx="14" cy="-5" r="1.8" class="st-f"/><circle cx="14" cy="5" r="1.8" class="st-f"/></g>`:`<g transform="translate(${x0+15} ${y(32)}) scale(.8)"><path d="${TREB}" class="st-s" style="stroke-width:2.4"/></g>`;
   lay.key.steps.forEach((st,j)=>{q+=`<g class="st-g" transform="translate(${x0+32+j*7} ${y(st-cv)}) scale(.85)">${ACC[lay.key.kind]}</g>`});
   if(s.first){const tx=x0+32+lay.key.n*7+9;q+=`<g class="st-ts" data-ts="${lay.ts.n}/${lay.ts.d}"><text class="st-n" x="${tx}" y="${yb-20}">${lay.ts.n}</text><text class="st-n" x="${tx}" y="${yb-4}">${lay.ts.d}</text></g>`}
   g+=`<g class="st-stf" data-staff="${k}">${q}</g>`}
  const yb2=ybs.b,hb=yb2-topT,ym=(topT+yb2)/2,xr=x0-3;
  g+=`<path class="st-l" style="stroke:var(--text,#111)" d="M${x0} ${topT}V${yb2}"/><path class="st-brace st-s" style="color:var(--text,#111);stroke-width:2.4" d="M${xr} ${topT}C${xr-8} ${r1(topT+hb*.12)} ${xr-1} ${r1(ym-hb*.2)} ${xr-9} ${r1(ym)}C${xr-1} ${r1(ym+hb*.2)} ${xr-8} ${r1(yb2-hb*.12)} ${xr} ${yb2}"/>`;
  for(const c of crow)g+=`<text class="st-ch" x="${c.x}" y="${Y0+13}" data-pos="${c.pos}" style="font-size:${c.fs}px">${esc(c.label)}</text>`;
  for(const k of ['t','b']){const yb=ybs[k],y=st=>yb-(st-GST[k].bs)*4,top=yb-32,beams={};
   for(const bar of s.bars){const its=bk(bar)[k];its.forEach((it,ix)=>{const hx=it.x;
    if(it.k==='r'){g+=it.dur==='w'?`<g class="st-g" transform="translate(${r1(bar.x+bar.w/2)} ${yb-24})">${RST.w}</g>`:`<g class="st-g" transform="translate(${hx} ${yb-16})">${RST[it.dur]}</g>`;return}
    const up=it.dir==='u',sx=up?hx+4.9:hx-4.9,cys=it.notes.map(n=>y(n.step)),low=Math.max(...cys),high=Math.min(...cys),near=up?low:high,far=up?high:low,tip=up?Math.min(far-28,y(GST[k].mid)):Math.max(far+28,y(GST[k].mid));
    const ln=new Set();let n='';
    for(const nt of it.notes){const cy=y(nt.step),off=nt.step-GST[k].bs,nx=nt.fl?hx+(up?9.8:-9.8):hx;
     for(let L=-2;L>=off-.5;L-=2)ln.add(`${r1(nx-9)} ${yb-L*4}H${r1(nx+9)}`);for(let L=10;L<=off+.5;L+=2)ln.add(`${r1(nx-9)} ${yb-L*4}H${r1(nx+9)}`);
     n+=`<ellipse data-m="${nt.midi}" cx="${r1(nx)}" cy="${cy}" rx="${it.dur==='w'?6.2:5.2}" ry="3.8" transform="rotate(-20 ${r1(nx)} ${cy})" class="${it.dur==='w'||it.dur==='h'?'st-o':'st-f'}"/>`;
     if(nt.acc)n+=`<g transform="translate(${r1(hx-11-nt.col*9-(it.fl&&!up?8:0))} ${cy}) scale(.85)">${ACC[nt.acc]}</g>`;
     if(it.dots)n+=`<circle cx="${r1(hx+9+(it.fl&&up?9.8:0))}" cy="${off%2?cy:cy-4}" r="1.5" class="st-f"/>`;
     if(it.tieNext){const nx2=gNext(its,ix,s,bar,k),dn=!up||it.dur==='w'?1:-1,x2=nx2==null?nx+16:nx2;n+=`<path class="st-s" d="M${r1(nx+2)} ${r1(cy+dn*5)}Q${r1((nx+x2)/2)} ${r1(cy+dn*12)} ${r1(x2-2)} ${r1(cy+dn*5)}"/>`}}
    if(ln.size)g+=`<path class="st-l" d="${[...ln].map(d=>'M'+d).join('')}"/>`;
    if(it.beam>=0)(beams[it.beam]=beams[it.beam]||{up,m:[]}).m.push({it,sx,near,far});
    else if(it.dur!=='w'){n+=`<path class="st-s" d="M${r1(sx)} ${r1(near)}V${r1(tip)}"/>`;if(it.u<4)for(let q=0;q<(it.u===1?2:1);q++){const d=up?1:-1,t=tip+(up?q*6:-q*6);n+=`<path class="st-s" style="stroke-width:1.8" d="M${r1(sx)} ${r1(t)}C${r1(sx)} ${r1(t+d*8)} ${r1(sx+9)} ${r1(t+d*10)} ${r1(sx+7)} ${r1(t+d*20)}"/>`}}
    g+=`<g class="st-g" data-i="${k}${it.i}" data-staff="${k}">${n}</g>`})}
   for(const q in beams){const B=beams[q],up=B.up,ys=B.m.map(m=>up?m.far-28:m.far+28),by=up?Math.min(...ys):Math.max(...ys),a=B.m[0],z=B.m[B.m.length-1],th=up?4:-4;let d='';
    for(const m of B.m)d+=`M${r1(m.sx)} ${r1(m.near)}V${r1(by)}`;
    g+=`<path class="st-s" style="color:var(--text,#111)" d="${d}"/><path class="st-t" style="color:var(--text,#111);stroke-width:4" d="M${r1(a.sx-.6)} ${r1(by+th/2)}H${r1(z.sx+.6)}"/>`;
    B.m.forEach((m,j)=>{if(m.it.u!==1)return;const nx=B.m[j+1],pv=B.m[j-1];let xa=m.sx,xb;if(nx&&nx.it.u===1)xb=nx.sx;else if(pv&&pv.it.u===1)return;else xb=nx?m.sx+7:m.sx-7;
     g+=`<path class="st-t" style="color:var(--text,#111);stroke-width:3" d="M${r1(Math.min(xa,xb))} ${r1(by+(up?6.5:-6.5))}H${r1(Math.max(xa,xb))}"/>`})}}
  const lastS=s===pl.systems[pl.systems.length-1];for(const bar of s.bars){const bx=r1(bar.x+bar.w),fin=lastS&&bar===s.bars[s.bars.length-1];g+=fin?`<path class="st-s" style="color:var(--text,#111)" d="M${bx-4} ${topT}V${yb2}"/><path class="st-t" style="color:var(--text,#111)" d="M${bx} ${topT}V${yb2}"/>`:`<path class="st-s st-bl" style="color:var(--text,#111)" d="M${bx} ${topT}V${yb2}"/>`}
  {const si=pl.systems.indexOf(s);for(const b of s.bars)BR.push({b:b.b,sys:si,x:b.x,w:b.w,y:r1(Y0),h:r1(yb2+beb-Y0)})}
  P.push(`<g class="st-sys">${g}</g>`);Y=yb2+beb+4}
 const H=Math.ceil(Y)+4,lab=o.label||`큰보표: ${nbar}마디, 음 ${lay.count}개`;if(o.out){o.out.bars=BR;o.out.W=pl.W;o.out.H=H}
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${pl.W} ${H}" width="100%" role="img" aria-label="${lab}" data-notes="${nh}" data-grand="1" style="display:block;max-width:${pl.W}px"><style>${CSS}</style>${P.join('')}</svg>`}
function gNext(its,ix,s,bar,k){for(let j=ix+1;j<its.length;j++)if(its[j].k==='n')return its[j].x;const nb=s.bars[s.bars.indexOf(bar)+1];if(nb)for(const it of (k==='t'?nb.t:nb.b2))if(it.k==='n')return it.x;return null}
/* 마디별 그려진 자리(5-C, 순수 함수): lay 가 layout()이면 단선율, grand()이면 큰보표. 돌려주는 값 = {bars:[{b,sys,x,y,w,h}], W, H}. b = 창 안 마디 번호(0부터, lay.bars 와 같은 순서),
   sys = 줄(시스템) 번호, x·w = 그 마디의 가로 범위, y·h = 그 줄의 세로 범위(코드 기호 줄 포함), 모두 SVG viewBox 좌표(svg()의 width 옵션 기준). svg()·svgGrand()가 그릴 때 같은 값을 o.out 에 채우므로 그림과 어긋나지 않는다 */
function barRects(lay,o={}){const out={bars:[],W:0,H:0};(lay&&lay.grand?svgGrand:svg)(lay,{...o,out});return out}
const api={barRects,hands,grand,placeGrand,svgGrand,keyName,keyLabel,ledgerOf,layout,place,svg,render,keySig,spell,split,beamGroups,chordRow,rests:(a,z)=>split(a,z-a,true)};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.Staff=api})(typeof window!=='undefined'?window:globalThis);
