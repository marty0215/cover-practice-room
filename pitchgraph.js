/* 보컬 스튜디오 음높이 그래프의 순수 계산(6-B). DOM·캔버스·오디오 없음: 목표 음 + 음높이 표본 → 그리기 좌표·cent 오차·±50 cent 밖 구간.
   입력은 index.html 따라 부르기가 이미 가진 값만 쓴다.
   - notes   : [시작 박, 길이(박), 음높이(MIDI)] 배열(시작 박 순서). 따라 부르기 목표 = fu.mel 과 같은 모양.
   - samples : fu.fr 와 같은 모양. [박, 음높이(MIDI, 이조 뺀 값), 가장 가까운 목표 음높이|null] 또는 null(소리 없음).
   cent 오차 = (내 음높이 - 목표) × 100. fold 면 한 옥타브 위·아래로 불러도 같은 음으로 본다(옥타브 무시).
   종류 k: 'in' = 목표 음 구간에서 ±tol cent 안, 'out' = 목표 음 구간에서 ±tol cent 밖, 'free' = 목표 음이 없는 박(비교하지 않음). */
(function(root){
'use strict';
const TOL=50,GAP=.5; /* GAP: 표본 사이가 이 박 수보다 벌어지면 선을 끊는다(index.html fuLine 과 같다) */
function centErr(p,target,fold){if(p==null||target==null||!isFinite(p)||!isFinite(target))return null;let d=p-target;if(fold)d-=12*Math.round(d/12);return d*100}
/* 시작 박 순서 배열에서 박 b 를 덮는 음(없으면 null) */
function noteAt(notes,b){for(const n of notes){if(n[0]>b)break;if(b<n[0]+n[1])return n}return null}
/* 곡 전체 목표 음의 높이 범위: 위·아래로 pad 반음 더하고 최소 minSpan 반음. 음이 없으면 def */
function pitchRange(notes,o){o=o||{};const pad=o.pad==null?2:o.pad,span=o.minSpan||12,def=o.def||[57,76];let lo=Infinity,hi=-Infinity;
 for(const n of notes||[]){if(n[2]<lo)lo=n[2];if(n[2]>hi)hi=n[2]}
 if(!isFinite(lo))return {lo:def[0],hi:def[1]};
 lo=Math.floor(lo-pad);hi=Math.ceil(hi+pad);
 if(hi-lo<span){const m=(hi+lo)/2;lo=Math.floor(m-span/2);hi=lo+span}
 return {lo,hi}}
/* 보이는 쪽의 첫 마디(0부터): 지금 마디 bar 가 들어가는 len 마디 칸 */
function page(bar,len,bars){len=Math.max(1,len|0);const last=Math.max(0,bars-len);return Math.max(0,Math.min(last,Math.floor(Math.max(0,bar)/len)*len))}
/* 좌표계: from(첫 마디, 0부터)·len(마디 수), 그림 영역 = 상자 w×h 안의 padL/padR/padT/padB 를 뺀 안쪽. x(박)·y(MIDI) 는 그 안쪽으로 보낸다 */
function geometry(o){const pl=o.padL==null?36:o.padL,pr=o.padR==null?8:o.padR,pt=o.padT==null?22:o.padT,pb=o.padB==null?8:o.padB,
  x0=pl,x1=o.w-pr,y0=pt,y1=o.h-pb,b0=o.from*4,b1=(o.from+o.len)*4,lo=o.lo,hi=o.hi,sx=(x1-x0)/(b1-b0),sy=(y1-y0)/(hi-lo);
 return {x0,x1,y0,y1,b0,b1,lo,hi,from:o.from,len:o.len,w:o.w,h:o.h,rowH:sy,x:b=>x0+(b-b0)*sx,y:p=>y1-(p-lo)*sy,beatOf:px=>b0+(px-x0)/sx}}
/* 마디 경계선(번호 포함): 보이는 쪽의 마디 시작마다 하나, 끝 경계(번호 없음)도 하나. total = 곡 마디 수 */
function barLines(g,total){const out=[];for(let i=0;i<=g.len;i++){const bar=g.from+i;if(total!=null&&bar>total)break;out.push({bar:bar+1,beat:bar*4,x:g.x(bar*4),label:i<g.len&&(total==null||bar<total)})}return out}
/* 목표 음 = 둥근 막대. 보이는 칸에 걸친 음만, 칸 밖은 잘라서 낸다. h = 한 반음 높이의 78%(4–16px) */
function noteBars(g,notes){const out=[],h=Math.max(4,Math.min(16,g.rowH*.78));
 for(const n of notes||[]){if(n[0]>=g.b1)break;if(n[0]+n[1]<=g.b0)continue;const a=Math.max(n[0],g.b0),e=Math.min(n[0]+n[1],g.b1),xa=g.x(a),xe=g.x(e);
  out.push({x:xa,y:g.y(n[2])-h/2,w:Math.max(2,xe-xa-1),h,r:Math.min(h/2,6),pitch:n[2],start:n[0],dur:n[1]})}
 return out}
/* 내 음높이 선: 연속한 표본을 종류가 바뀔 때마다 끊어 구간으로 낸다. 바뀌는 곳은 앞 구간의 마지막 점을 새 구간 첫 점으로 되풀이해 선이 이어진다.
   표본 하나뿐인 구간도 점 하나로 낸다. 반환 = {segs:[{k,pts:[[x,y],...],c:[cent,...]}], n, nIn, nOut, nFree}(표본 수, 보이는 칸 안만) */
function pitchLine(g,samples,notes,o){o=o||{};const tol=o.tol==null?TOL:o.tol,fold=!!o.fold,mid=(g.lo+g.hi)/2,segs=[];let cur=null,prev=null,nIn=0,nOut=0,nFree=0;
 const cut=()=>{cur=null};
 for(const f of samples||[]){if(!f){cut();prev=null;continue}const b=f[0];
  if(b<g.b0-GAP||b>g.b1+GAP){cut();prev=null;continue}
  if(prev&&b-prev>GAP)cut();prev=b;
  if(b<g.b0||b>g.b1){cut();continue}
  const nt=noteAt(notes||[],b);let p=f[1],k,c=null;
  if(nt){c=centErr(p,nt[2],fold);k=Math.abs(c)>tol?'out':'in';if(fold)p=nt[2]+c/100}
  else{k='free';if(fold)p-=12*Math.round((p-(f[2]!=null?f[2]:mid))/12)}
  const pt=[g.x(b),g.y(p)];
  if(k==='in')nIn++;else if(k==='out')nOut++;else nFree++;
  if(!cur||cur.k!==k){const last=cur&&cur.pts.length?cur.pts[cur.pts.length-1]:null;cur={k,pts:last?[last]:[],c:[]};segs.push(cur)}
  cur.pts.push(pt);cur.c.push(c)}
 return {segs,n:nIn+nOut+nFree,nIn,nOut,nFree}}
const api={TOL,GAP,centErr,noteAt,pitchRange,page,geometry,barLines,noteBars,pitchLine};
if(typeof module==='object'&&module.exports)module.exports=api;else root.PitchGraph=api;
})(typeof window!=='undefined'?window:globalThis);
