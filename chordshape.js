/* 코드표 운지 계산(순수 함수): 기타·우쿨렐레 운지, 하이코드(E형·A형 바레), 베이스 4프렛 상자, 건반 자리바꿈, 구성음 판정, 인라인 SVG.
   DOM·오디오를 만지지 않는다. 운지는 코드 이름에서 규칙으로 계산한 자리이며 연주로 확인한 것이 아니다.
   음 번호는 샤프 기준 반음 0..11(C=0). 줄 배열은 낮은 줄 → 높은 줄. */
(function(root){'use strict';
const TUNE={guitar:[40,45,50,55,59,64],bass:[28,33,38,43],uke:[67,60,64,69]};
const INST_KO={guitar:'기타',bass:'베이스',uke:'우쿨렐레',keys:'건반'};
const QT={'':[0,4,7],m:[0,3,7],'7':[0,4,7,10],maj7:[0,4,7,11],m7:[0,3,7,10],sus4:[0,5,7],sus2:[0,2,7],dim:[0,3,6]};
const QUALS=Object.keys(QT);
const CRE=/^([A-G][#b]?)(maj7|m7|m|7|sus4|sus2|dim)?(?:\/([A-G][#b]?))?$/;
const PCL={C:0,D:2,E:4,F:5,G:7,A:9,B:11},pcOf=s=>(PCL[s[0]]+(s[1]==='#'?1:s[1]==='b'?-1:0)+12)%12;
const mod=n=>((n%12)+12)%12;
const SHARP=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const DEG=['R','b2','2','b3','3','4','b5','5','#5','6','b7','7'];
const DEGKO={R:'근음',b2:'♭2도','2':'2도',b3:'♭3도','3':'3도','4':'4도',b5:'♭5도','5':'5도','#5':'♯5도','6':'6도',b7:'♭7도','7':'7도'};
const dispDeg=d=>d.replace('b','♭').replace('#','♯');
const degKo=d=>DEGKO[d]||'';

/* 코드 이름 'C','F#m7','Bb','D/F#' → {root,q,bass}. 'C|G' 같은 반마디 묶음은 받지 않는다 */
function parse(name){const m=CRE.exec(String(name||''));if(!m)return null;const r=pcOf(m[1]),b=m[3]?pcOf(m[3]):null;return {root:r,q:m[2]||'',bass:b===r?null:b}}
function degLabel(semi,q){const s=mod(Math.round(semi));return DEG[s]}
/* 구성음: req = 반드시 들어가야 하는 음(근음·3도 또는 sus 음·7도·dim 의 ♭5·슬래시 베이스), opt = 빼도 되는 5도 */
function chordPcs(c){const q=QT[c.q]?c.q:'',iv=QT[q],r=c.root,req=[mod(r)],opt=[];
 if(q==='dim')req.push(mod(r+3),mod(r+6));
 else{req.push(mod(r+iv[1]));if(iv.length>3)req.push(mod(r+iv[3]));opt.push(mod(r+7))}
 const bass=c.bass==null?mod(r):mod(c.bass);
 if(c.bass!=null){const i=opt.indexOf(bass);if(i>=0)opt.splice(i,1);if(!req.includes(bass))req.push(bass)}
 return {req:req.sort((a,b)=>a-b),opt:opt.sort((a,b)=>a-b),bass}}
const allPcs=c=>{const p=chordPcs(c);return new Set([...p.req,...p.opt])};
const plain=c=>({root:c.root,q:c.q,bass:null});

/* 누르는 손가락 수와 바레: 가장 낮은 누름 프렛이 2줄 이상이고 그 사이에 개방·안 치는 줄이 없으면 검지 하나로 센다 */
function analyze(frets){
 const pr=[];frets.forEach((f,i)=>{if(f!=null&&f>0)pr.push(i)});
 if(!pr.length)return {fingers:0,barre:null,min:0,max:0,width:0,pressed:0};
 const fs=pr.map(i=>frets[i]),mn=Math.min(...fs),mx=Math.max(...fs),at=pr.filter(i=>frets[i]===mn);
 let barre=null,fingers=pr.length;
 if(at.length>=2){const a=at[0],b=at[at.length-1];let ok=true;for(let i=a;i<=b;i++){if(frets[i]==null||frets[i]<mn){ok=false;break}}
  if(ok){barre={fret:mn,from:a,to:b};fingers=1+pr.length-at.length}}
 return {fingers,barre,min:mn,max:mx,width:mx-mn+1,pressed:pr.length}}

function mkShape(inst,frets,kind,P,c,extra){
 const tun=TUNE[inst],a=analyze(frets),muted=frets.filter(f=>f==null).length,sounding=frets.length-muted;
 const degs=frets.map((f,i)=>f==null?null:degLabel(mod(tun[i]+f-c.root),c.q));
 const base=a.pressed&&a.max>4?a.min:1;
 const score=a.fingers+.5*a.width+.15*a.min+1.5*muted-.3*sounding;
 return Object.assign({inst,frets:frets.slice(),base,barre:a.barre,degs,kind,score:Math.round(score*1000)/1000,key:frets.map(f=>f==null?'x':f).join('-')},extra||{})}

/* 기타·우쿨렐레 열린·닫힌 운지 */
function voicings(c,inst,o){o=o||{};const span=o.span==null?3:o.span;
 let l=voicings1(c,inst,o);
 /* 폭 3프렛 안에 자리가 없으면 4프렛까지 넓혀 본다(우쿨렐레 일부 sus2·dim 등) */
 if(!l.length&&span<4&&o.span==null)l=voicings1(c,inst,Object.assign({},o,{span:4}));
 if(!l.length&&c.bass!=null)l=voicings(plain(c),inst,o).map(s=>Object.assign({},s,{note:'베이스 음은 베이스 파트'}));
 return l}
function voicings1(c,inst,o){o=o||{};const maxFret=o.maxFret==null?12:o.maxFret,span=o.span==null?3:o.span,max=o.max==null?8:o.max;
 const tun=TUNE[inst];if(!tun||inst==='bass')return [];
 const P=chordPcs(c),allow=allPcs(c),n=tun.length,maxMute=inst==='guitar'?2:0,found=new Map();
 const lowPc=P.bass;
 for(let mute=0;mute<=maxMute;mute++){
  const fr=new Array(n).fill(null);
  const rec=(i,mn,mx)=>{
   if(i===n){
    const snd=[];let low=1e9;for(let s=mute;s<n;s++){const p=tun[s]+fr[s];snd.push(mod(p));if(p<low)low=p}
    for(const r of P.req)if(!snd.includes(r))return;
    if(inst==='guitar'&&mod(low)!==lowPc)return;
    const a=analyze(fr);if(a.fingers>4)return;
    if(a.max>5&&fr.includes(0))return; /* 높은 프렛을 누르면서 개방현을 섞는 자리는 쓰지 않는다 */
    const key=fr.map(f=>f==null?'x':f).join('-');
    if(!found.has(key)){const sh=mkShape(inst,fr,fr.includes(0)?'open':'closed',P,c);found.set(key,sh)}
    return}
   for(let f=0;f<=maxFret;f++){if(!allow.has(mod(tun[i]+f)))continue;let nmn=mn,nmx=mx;
    if(f>0){nmn=Math.min(mn,f);nmx=Math.max(mx,f);if(nmx-nmn+1>span)continue}
    fr[i]=f;rec(i+1,nmn,nmx)}
   fr[i]=null};
  rec(mute,99,0)}
 /* 슬래시 베이스를 지킬 자리가 없으면 voicings 가 베이스 음을 뺀 같은 코드의 자리로 대신하고 표시한다 */
 return [...found.values()].sort((a,b)=>a.score-b.score||(a.key<b.key?-1:1)).slice(0,max)}

/* 하이코드(바레): 낮은 E줄 근음 E형, A줄 근음 A형만. 근음 프렛 0이면 12프렛(개방현 없음) */
const BE={'':[0,2,2,1,0,0],m:[0,2,2,0,0,0],'7':[0,2,0,1,0,0],maj7:[0,null,1,1,0,null],m7:[0,2,0,0,0,0],sus4:[0,2,2,2,0,0],sus2:null,dim:null};
const BA={'':[null,0,2,2,2,0],m:[null,0,2,2,1,0],'7':[null,0,2,0,2,0],maj7:[null,0,2,1,2,0],m7:[null,0,2,0,1,0],sus4:[null,0,2,2,3,0],sus2:[null,0,2,2,0,0],dim:[null,0,1,2,1,null]};
function barreShapes(c){const out=[],P=chordPcs(plain(c)),pc=plain(c);const extra=c.bass!=null?{note:'베이스 음은 베이스 파트'}:{};
 for(const [form,T,rootStr,tune0] of [['barreE',BE,0,4],['barreA',BA,1,9]]){
  const t=T[c.q];if(!t)continue;
  let rf=mod(c.root-tune0);if(rf===0)rf=12;
  const add=Math.max(...t.filter(x=>x!=null));if(rf+add>15)continue;
  const fr=t.map(x=>x==null?null:rf+x);
  const sh=mkShape('guitar',fr,form,P,pc,extra);
  const zeros=t.map((x,i)=>x===0?i:-1).filter(i=>i>=0);
  sh.barre={fret:rf,from:zeros[0],to:zeros[zeros.length-1]};
  sh.base=rf;sh.form=form;sh.rootString=rootStr;
  /* 막대 하나 + 나머지 손가락으로 다시 계산 */
  const pr=fr.map((f,i)=>f!=null&&f>rf?1:0).reduce((a,b)=>a+b,0);
  sh.score=Math.round((1+pr+.5*(add+1)+.15*rf+1.5*fr.filter(f=>f==null).length-.3*fr.filter(f=>f!=null).length)*1000)/1000;
  out.push(sh)}
 return out.sort((a,b)=>a.score-b.score||(a.key<b.key?-1:1))}

/* 베이스 4프렛 상자: base..base+3 프렛(base 0이면 0..3, 개방 포함) 안에 구성음 전부 */
function bassWindows(c){const tun=TUNE.bass,P=chordPcs(c),all=allPcs(c),out=[];
 for(let base=0;base<=12;base++){
  const dots=[];for(let s=0;s<4;s++)for(let f=base;f<=base+3;f++){const pc=mod(tun[s]+f);if(!all.has(pc))continue;dots.push({s,f,deg:degLabel(mod(pc-c.root),c.q),root:pc===P.bass})}
  if(![...all].every(pc=>dots.some(d=>mod(tun[d.s]+d.f)===pc)))continue;
  if(!dots.some(d=>d.root))continue;
  const lowRoot=dots.some(d=>d.root&&d.s<=1);
  out.push({inst:'bass',base,dots,key:'b'+base,score:(lowRoot?0:2)+base*.05,lowRoot})}
 return out}
function bassBox(c,o){const w=bassWindows(c);if(!w.length)return null;const from=o&&o.from!=null?o.from:null;
 if(from==null)return w.slice().sort((a,b)=>a.score-b.score||a.base-b.base)[0];
 return w.slice().sort((a,b)=>Math.abs(a.base-from)-Math.abs(b.base-from)||a.score-b.score)[0]}

function handPos(s){if(!s)return 0;if(s.inst==='bass')return s.base+1.5;
 const p=s.frets.filter(f=>f!=null&&f>0);return p.length?p.reduce((a,b)=>a+b,0)/p.length:0}

/* 한 코드의 후보 자리 */
function candidates(c,inst,o){o=o||{};
 if(inst==='bass')return bassWindows(c);
 if(inst==='guitar'&&o.barre){const b=barreShapes(c);if(b.length)return b}
 return voicings(c,inst,{max:o.max==null?12:o.max})}

/* 코드열 전체에서 이전 자리와 손 위치(프렛) 거리가 가장 적게 이어지는 자리를 고른다. picks[i]=자리 key 이면 그 자리로 고정 */
function pickPath(chords,inst,o){o=o||{};const picks=o.picks||{},cand=chords.map((c,i)=>{let l=candidates(c,inst,o);if(picks[i]!=null){const f=l.find(s=>s.key===picks[i]);if(f)l=[f]}return l});
 const n=chords.length,dp=[],bk=[];
 for(let i=0;i<n;i++){const L=cand[i];dp[i]=[];bk[i]=[];
  for(let j=0;j<L.length;j++){const own=.3*(L[j].score||0);
   if(i===0){dp[i][j]=own;bk[i][j]=-1;continue}
   let best=1e18,bi=-1;const pl=cand[i-1];
   if(!pl.length){best=0;bi=-1}else for(let k=0;k<pl.length;k++){const v=dp[i-1][k]+Math.abs(handPos(L[j])-handPos(pl[k]));if(v<best){best=v;bi=k}}
   dp[i][j]=best+own;bk[i][j]=bi}}
 const res=new Array(n).fill(null);let j=-1;
 for(let i=n-1;i>=0;i--){const L=cand[i];if(!L.length){j=-1;continue}
  if(j<0||j>=L.length){let b=1e18;j=0;for(let k=0;k<L.length;k++)if(dp[i][k]<b){b=dp[i][k];j=k}}
  res[i]=L[j];j=bk[i][j]}
 return res}

/* 건반: 오른손 3~4음(구성음 전부, 4음 코드는 5도 생략 가능)을 [lo,hi] 안에서, 이전 자리와 음 이동 합이 가장 적은 자리바꿈. 왼손 = 베이스 음 하나 */
function keysOptions(c,prev,o){o=o||{};const lo=o.lo==null?53:o.lo,hi=o.hi==null?74:o.hi,pc=chordPcs(plain(c)),full=[...pc.req,...pc.opt],noFive=pc.req;
 const sets=[full];if(noFive.length<full.length&&noFive.length>=3)sets.push(noFive);
 const res=new Map();
 for(const set of sets){
  const pos=set.map(p=>{const a=[];for(let m=lo;m<=hi;m++)if(mod(m)===p)a.push(m);return a});
  if(pos.some(a=>!a.length))continue;
  const rec=(i,cur)=>{if(i===pos.length){const s=cur.slice().sort((a,b)=>a-b);if(s[s.length-1]-s[0]>12)return;
    const key=s.join('-');if(res.has(key))return;
    let cost;if(prev&&prev.length)cost=s.reduce((t,m)=>t+Math.min(...prev.map(p=>Math.abs(m-p))),0);
    else cost=Math.abs(s.reduce((t,m)=>t+m,0)/s.length-63)*.4;
    if(set!==full)cost+=.5;res.set(key,{right:s,cost});return}
   for(const m of pos[i]){cur.push(m);rec(i+1,cur);cur.pop()}};
  rec(0,[])}
 const bp=chordPcs(c).bass;let left=null;{const a=[];for(let m=36;m<=52;m++)if(mod(m)===bp)a.push(m);if(a.length)left=a.sort((x,y)=>Math.abs(x-44)-Math.abs(y-44))[0]}
 return [...res.values()].sort((a,b)=>a.cost-b.cost||(a.right.join()<b.right.join()?-1:1)).map(x=>({right:x.right,left,cost:Math.round(x.cost*100)/100,key:x.right.join('-')+'/'+left}))}
function keysVoicing(c,prev,o){const l=keysOptions(c,prev,o);return l.length?{right:l[0].right,left:l[0].left}:{right:[],left:null}}
function keysPath(chords,o){o=o||{};const picks=o.picks||{};let prev=null;return chords.map((c,i)=>{const l=keysOptions(c,prev,o);let s=l[0];if(picks[i]!=null){const f=l.find(x=>x.key===picks[i]);if(f)s=f}if(s)prev=s.right;return s||null})}

/* F6: 마이크 음(MIDI, 소수 가능)이 코드 구성음에 ±tol cent 안인지. 옥타브 무시. deg 는 맞은 구성음의 도수 */
function toneOf(midi,c,o){const tol=o&&o.tol!=null?o.tol:50,all=allPcs(c);let best=null;
 for(const p of all){let d=((midi-p)%12+12)%12;if(d>6)d-=12;if(!best||Math.abs(d)<Math.abs(best.d))best={d,p}}
 const cents=Math.round(best.d*100*10)/10,inChord=Math.abs(cents)<=tol;
 return {deg:inChord?degLabel(mod(best.p-c.root),c.q):null,cents,inChord}}

/* ---------- SVG: 색은 class 만 쓴다(cd-r 근음·cd-3·cd-5·cd-7·cd-x). 실제 색은 페이지 CSS 의 토큰 ---------- */
const degClass=d=>d==='R'?'cd-r':(d==='3'||d==='b3')?'cd-3':(d==='5'||d==='b5'||d==='#5')?'cd-5':(d==='7'||d==='b7')?'cd-7':'cd-x';
const esc=s=>String(s).replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]));
const r1=n=>Math.round(n*10)/10;
function ariaText(s,name){const ko=INST_KO[s.inst]||'',nm=name?' '+name:'';
 if(s.inst==='bass'){const root=s.dots.filter(d=>d.root).map(d=>`${4-d.s}번줄 ${d.f===0?'개방':d.f+'프렛'}`).join(', ');
  return `${ko}${nm}: ${s.base===0?'개방 포함 0~3프렛':s.base+'~'+(s.base+3)+'프렛'} 한 손 자리, 근음 ${root}, 구성음 ${s.dots.length}개`}
 if(s.right){const l=s.left!=null?`, 왼손 ${SHARP[mod(s.left)]}`:'';return `${ko}${nm}: 오른손 ${s.right.map(m=>SHARP[mod(m)]).join(' ')}${l}`}
 const n=s.frets.length,parts=s.frets.map((f,i)=>{const no=n-i;if(f==null)return `${no}번줄 안 침`;const d=DEGKO[s.degs[i]]||'';return `${no}번줄 ${f===0?'개방':f+'프렛'} ${d}`});
 return `${ko}${nm}: ${parts.join(', ')}${s.barre?`, ${s.barre.fret}프렛 바레`:''}`}

function svg(s,o){o=o||{};const w=o.w||96,h=o.h||124,name=o.name||'',lab=esc(ariaText(s,name));
 const bass=s.inst==='bass',n=bass?4:s.frets.length,padL=15,padR=9,top=22,rows=4,rowH=(h-top-6)/rows,gap=(w-padL-padR)/(n-1);
 const X=i=>r1(padL+i*gap),Y=r=>r1(top+r*rowH),rad=Math.min(6.6,gap*.42,rowH*.3);
 let base=s.base,show0=false;
 if(bass){show0=s.base===0;base=show0?1:s.base}
 const nut=base<=1;let p='';
 p+=`<svg class="cdsvg${bass?' cd-box':''}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${lab}" focusable="false">`;
 for(let r=0;r<=rows;r++)p+=`<line class="cd-f${r===0&&nut?' cd-nut':''}" x1="${X(0)}" y1="${Y(r)}" x2="${X(n-1)}" y2="${Y(r)}"/>`;
 for(let i=0;i<n;i++)p+=`<line class="cd-s" x1="${X(i)}" y1="${Y(0)}" x2="${X(i)}" y2="${Y(rows)}"/>`;
 if(!nut)p+=`<text class="cd-n" x="${padL-5}" y="${r1(Y(0)+rowH/2)}" text-anchor="end" dominant-baseline="central">${base}</text>`;
 const dot=(i,fret,deg,big)=>{const row=fret-base;if(row<0||row>=rows)return '';const cy=r1(Y(row)+rowH/2);
  return `<circle class="cd-d ${degClass(deg)}" cx="${X(i)}" cy="${cy}" r="${r1(big?rad+1.4:rad)}"/><text class="cd-t" x="${X(i)}" y="${cy}" text-anchor="middle" dominant-baseline="central">${esc(dispDeg(deg))}</text>`};
 const open=(i,deg)=>`<circle class="cd-o ${degClass(deg)}" cx="${X(i)}" cy="${r1(top-9)}" r="5.4"/><text class="cd-t cd-ot" x="${X(i)}" y="${r1(top-9)}" text-anchor="middle" dominant-baseline="central">${esc(dispDeg(deg))}</text>`;
 if(bass){
  for(const d of s.dots){if(d.f===0){p+=open(d.s,d.deg);continue}
   p+=dot(d.s,d.f,d.deg,d.root)+(d.root?`<circle class="cd-rk" cx="${X(d.s)}" cy="${r1(Y(d.f-base)+rowH/2)}" r="${r1(rad+3)}"/>`:'')}
 }else{
  if(s.barre&&s.barre.fret>=base&&s.barre.fret-base<rows){const row=s.barre.fret-base;p+=`<rect class="cd-b" x="${r1(X(s.barre.from)-rad)}" y="${r1(Y(row)+rowH/2-rad*.8)}" width="${r1(X(s.barre.to)-X(s.barre.from)+2*rad)}" height="${r1(rad*1.6)}" rx="${r1(rad*.8)}"/>`}
  s.frets.forEach((f,i)=>{
   if(f==null)p+=`<text class="cd-m" x="${X(i)}" y="${r1(top-9)}" text-anchor="middle" dominant-baseline="central">×</text>`;
   else if(f===0)p+=open(i,s.degs[i]);
   else p+=dot(i,f,s.degs[i],false)})}
 return p+'</svg>'}

function svgKeys(v,rootPc,o){o=o||{};const w=o.w||150,h=o.h||56,lo=52,hi=76;
 const whites=[];for(let m=lo;m<=hi;m++)if(![1,3,6,8,10].includes(mod(m)))whites.push(m);
 const kw=w/whites.length,wx=m=>whites.indexOf(m)*kw,rt=new Set(v.right||[]);
 let p=`<svg class="cdsvg cd-keys" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(ariaText(Object.assign({inst:'keys'},v),o.name||''))}" focusable="false">`;
 for(const m of whites){const on=rt.has(m),isR=on&&mod(m)===rootPc;p+=`<rect class="cd-k${on?' cd-on':''}${isR?' cd-r':''}" x="${r1(wx(m))}" y="1" width="${r1(kw)}" height="${h-2}"/>`}
 for(let m=lo;m<=hi;m++){if(![1,3,6,8,10].includes(mod(m)))continue;const x=wx(m-1)+kw*.68,on=rt.has(m),isR=on&&mod(m)===rootPc;
  p+=`<rect class="cd-kb${on?' cd-on':''}${isR?' cd-r':''}" x="${r1(x)}" y="1" width="${r1(kw*.64)}" height="${r1((h-2)*.6)}"/>`}
 return p+'</svg>'}

/* ---------- 5-D 기타 연습: 카포(운지 표시만)·지판 데이터·마디 16칸·구성음. 모두 순수 함수 ----------
   카포 n = 소리 나는 코드를 n 반음 내린 코드의 모양으로 짚는다(예: 카포 2 에서 A 는 G 모양). 이 계산은 화면 표시용이며 재생하는 음에는 쓰지 않는다. */
const CAPO_MAX=7;
const capoClamp=n=>Math.max(0,Math.min(CAPO_MAX,Math.round(+n)||0));
const SHAPE_NAMES=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
function shapeName(c){return SHAPE_NAMES[mod(c.root)]+(c.q||'')+(c.bass!=null&&c.bass!==c.root?'/'+SHAPE_NAMES[mod(c.bass)]:'')}
function capoChord(c,n){n=capoClamp(n);return {root:mod(c.root-n),q:c.q,bass:c.bass==null?null:mod(c.bass-n)}}
function capoLabel(n,name){n=capoClamp(n);return n?`(카포 ${n}) ${name} 모양`:`${name} 모양`}
/* 한 코드의 카포 운지: {capo, chord(내린 코드), name(모양 이름), label, shape(기타 자리 또는 null), count(후보 수)}. o.barre 하이코드, o.key 고른 자리 */
function capoFingering(c,n,o){o=o||{};n=capoClamp(n);const ch=capoChord(c,n),name=shapeName(ch);
 const l=candidates(ch,'guitar',{barre:!!o.barre,max:12}).slice().sort((a,b)=>(a.score||0)-(b.score||0)||(a.key<b.key?-1:1));
 const shape=o.key!=null?(l.find(s=>s.key===o.key)||l[0]||null):(l[0]||null);
 return {capo:n,chord:ch,name,label:capoLabel(n,name),shape,count:l.length}}
/* 코드 구성음 순서(근음·3도·5도·7도, 슬래시 베이스는 맨 끝): [{pc,deg}] */
function chordTones(c){const q=QT[c.q]?c.q:'',out=QT[q].map(i=>({pc:mod(c.root+i),deg:degLabel(i,q)}));
 if(c.bass!=null&&!out.some(t=>t.pc===mod(c.bass)))out.push({pc:mod(c.bass),deg:degLabel(mod(c.bass-c.root),q)});return out}
/* 지판 그림 데이터: 기타 자리 하나 → 6줄·보이는 프렛 범위·누른 자리·개방줄·안 치는 줄·바레. 줄 번호 s 는 0=가장 낮은 줄(6번줄). 손가락 번호는 만들지 않는다.
   from..to = 보이는 프렛(상대 프렛, 카포가 있으면 카포 위가 1). nut = 1프렛부터 보임. capo 는 그대로 돌려줘 그림이 실제 프렛 번호(capo+상대)를 쓰게 한다 */
function fretboard(shape,o){if(!shape||shape.inst!=='guitar'||!Array.isArray(shape.frets))return null;o=o||{};
 const fr=shape.frets,n=fr.length,win=o.win||5,pr=fr.filter(f=>f!=null&&f>0),mx=pr.length?Math.max(...pr):0,mn=pr.length?Math.min(...pr):0;
 let from=shape.base>1?shape.base:1;if(mx>from+win-1)from=mn;const to=from+win-1;
 const open=[],muted=[],dots=[];
 fr.forEach((f,s)=>{if(f==null)muted.push(s);else if(f===0)open.push(s);else dots.push({s,f,deg:shape.degs?shape.degs[s]:null,root:!!(shape.degs&&shape.degs[s]==='R')})});
 const b=shape.barre&&shape.barre.fret>=from&&shape.barre.fret<=to?{fret:shape.barre.fret,from:shape.barre.from,to:shape.barre.to}:null;
 return {strings:n,from,to,frets:win,nut:from===1,open,muted,dots,barre:b,capo:capoClamp(o.capo),degs:shape.degs?shape.degs.slice():[],key:shape.key}}
/* 마디 안 칸 격자: 박자 문자열('4/4')→ 칸 수. 사이트의 박은 4분음표(한 마디 = num*4/den 박)이고 칸 = 16분음표(박당 4칸). 4/4 → 16칸, 3/4·6/8 → 12칸 */
function gridFor(meter){const m=/^(\d+)\/(\d+)$/.exec(String(meter||'4/4')),num=m?+m[1]:4,den=m?+m[2]:4,beats=num*4/den;return {beats,sub:4,n:Math.max(1,Math.round(beats*4))}}
/* 지금 마디의 칸별 친 자리: notes = [박 시작, 길이, midi, 세기] (생성된 반주 그대로), bar = 0부터. 그 마디에서 시작하는 음만, 가장 가까운 칸에 놓는다(스트럼의 줄 간 지연은 같은 칸).
   칸마다 {on, count(음 수), vel(가장 센 세기), low·high(가장 낮은·높은 음)}. 받은 음을 바꾸지 않는다 */
function barCells(notes,bar,o){o=o||{};const g=o.beats?{beats:o.beats,sub:o.sub||4,n:Math.round(o.beats*(o.sub||4))}:gridFor(o.meter),bs=g.beats,n=g.n,sub=g.sub,eps=1e-6;
 const cells=Array.from({length:n},(_,i)=>({i,on:false,count:0,vel:0,low:null,high:null}));let total=0;
 for(const x of notes||[]){const t=x[0];if(!(Math.floor(t/bs+eps)===bar))continue;const i=Math.min(n-1,Math.max(0,Math.round((t-bar*bs)*sub))),c=cells[i];
  c.on=true;c.count++;c.vel=Math.max(c.vel,x[3]||0);c.low=c.low==null?x[2]:Math.min(c.low,x[2]);c.high=c.high==null?x[2]:Math.max(c.high,x[2]);total++}
 return {n,beats:bs,sub,cells,total,onCells:cells.filter(c=>c.on).length}}
/* 어느 파트를 보일지: 기타 파트(음이 하나라도 있으면)가 먼저, 없으면 건반, 둘 다 없으면 null */
function pickPart(parts){const has=k=>!!(parts&&parts[k]&&parts[k].length);return has('guitar')?'guitar':has('keys')?'keys':null}

const api={TUNE,INST_KO,QT,QUALS,parse,degLabel,degClass,dispDeg,degKo,chordPcs,voicings,barreShapes,bassBox,bassWindows,candidates,handPos,pickPath,keysVoicing,keysOptions,keysPath,toneOf,svg,svgKeys,ariaText,CAPO_MAX,capoClamp,shapeName,capoChord,capoLabel,capoFingering,chordTones,fretboard,gridFor,barCells,pickPart};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ChordShape=api})(typeof window!=='undefined'?window:globalThis);
