/* 반주 스튜디오(#band) 순수 계산(5-B): DOM·오디오·캔버스 없음. 마디 ↔ x, 확대 범위, 음 막대·드럼 칸 좌표, 파형 피크 축약, 분할 막대 값, 소리 나는 파트 판정.
   좌표 규칙: view = {start, len} (start 는 0부터 센 첫 마디, len 은 보이는 마디 수). 한 마디 = 4박. x 는 0..W(픽셀).
   음 데이터는 곡의 채보 배열 그대로 [시작 박, 길이 박, 음 번호(, 세기)] (index.html 의 song.parts[파트]) — 여기서 새 음을 만들지 않는다. */
(function(root){
'use strict';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const int=(v,d)=>{v=Math.round(+v);return Number.isFinite(v)?v:d};
/* ── 확대·축소 ── */
/* 마디 수 단계: 4·8·16(곡보다 짧을 때만) + 전체. 곡이 4마디 이하면 전체 하나 */
function zoomLevels(total){total=Math.max(1,int(total,1));const o=[];for(const n of [4,8,16])if(n<total)o.push(n);o.push(total);return o}
function viewRange(start,len,total){total=Math.max(1,int(total,1));len=clamp(int(len,total),1,total);start=clamp(int(start,0),0,total-len);return {start,len}}
/* anchor(마디, 소수 가능)가 화면에서 있던 비율을 새 길이에서도 지키며 확대·축소 */
function zoomTo(view,total,newLen,anchor){const f=view.len>0?clamp((anchor-view.start)/view.len,0,1):0,len=clamp(int(newLen,view.len),1,Math.max(1,int(total,1)));return viewRange(Math.round(anchor-f*len),len,total)}
/* 단계 하나 이동. dir>0 = 확대(마디 수 줄임), dir<0 = 축소. 지금 길이가 단계에 없으면 그보다 큰 첫 단계를 지금 단계로 본다 */
function zoomStep(len,total,dir){const L=zoomLevels(total);let i=L.findIndex(n=>n>=len);if(i<0)i=L.length-1;return L[clamp(i-(dir>0?1:-1),0,L.length-1)]}
/* 재생 위치(마디)가 화면 밖이면 그 마디가 들어가는 쪽으로 한 쪽씩(len 마디 단위) 넘긴 시작 마디. 안이면 그대로 */
function pageStart(bar,view,total){if(bar>=view.start&&bar<view.start+view.len)return view.start;return viewRange(Math.floor(bar/view.len)*view.len,view.len,total).start}
/* 한 쪽 이동(dir=±1): len 마디 */
function pageBy(view,total,dir){return viewRange(view.start+(dir>0?1:-1)*view.len,view.len,total).start}
/* ── 마디 ↔ x ── */
const beatX=(beat,view,W)=>(beat-view.start*4)/(view.len*4)*W;
const beatOfX=(x,view,W)=>view.start*4+clamp(x,0,W)/W*view.len*4;
function barOfX(x,view,W){if(!(W>0))return view.start;return clamp(view.start+Math.floor(clamp(x,0,W-1e-9)/W*view.len),view.start,view.start+view.len-1)}
function playheadX(beat,view,W){const x=beatX(beat,view,W);return x<0||x>W?null:x}
/* 마디 a..b(0부터, 끝 포함)가 화면에서 차지하는 {x,w}. 화면 밖이면 null */
function barRect(a,b,view,W){const l=clamp(beatX(Math.min(a,b)*4,view,W),0,W),r=clamp(beatX((Math.max(a,b)+1)*4,view,W),0,W);return r>l?{x:l,w:r-l}:null}
/* 끌기 a→b(마디 0부터) → setLoopBars 인자(1부터, 끝 포함) */
const dragLoop=(a,b)=>({a:Math.min(a,b)+1,b:Math.max(a,b)+1});
/* 마디 번호를 붙일 간격: 라벨 사이가 minPx 이상이 되는 가장 작은 1·2·4·8·16·32 */
function labelStep(len,W,minPx){const per=W/Math.max(1,len);for(const s of [1,2,4,8,16,32,64])if(per*s>=(minPx||28))return s;return 128}
/* 마디 칸 폭에 따른 표시 밀도: lg(코드·로마숫자) · md(코드) · sm(코드 작게) · xs(번호만) */
const density=cellW=>cellW>=64?'lg':cellW>=40?'md':cellW>=22?'sm':'xs';
/* ── 음 막대 ── */
/* 음 배열의 음높이 범위 {lo,hi}(최소 한 옥타브 폭으로 넓혀 가운데 맞춤). 음이 없으면 null */
function pitchRange(notes){let lo=Infinity,hi=-Infinity;for(const n of notes||[]){if(n[2]<lo)lo=n[2];if(n[2]>hi)hi=n[2]}if(lo>hi)return null;const w=hi-lo,span=Math.max(w,11),pad=(span-w)/2;return {lo:lo-pad,hi:hi+pad}}
/* 화면 안의 음마다 [x,y,w,h,원래 번호]. y 는 높은 음이 위. 화면 밖 음은 건너뜀. 너비는 최소 minW */
function noteRects(notes,view,W,H,pr,o){o=o||{};const pad=o.pad==null?4:o.pad,minW=o.minW||2,v0=view.start*4,v1=v0+view.len*4,out=[];if(!notes||!pr||!(W>0)||!(H>0))return out;
 const span=pr.hi-pr.lo+1,rh=clamp((H-2*pad)/span,2,o.maxH||6),room=Math.max(0,H-2*pad-rh),den=Math.max(1,pr.hi-pr.lo);
 for(let i=0;i<notes.length;i++){const n=notes[i],s=n[0],e=s+n[1];if(e<=v0||s>=v1)continue;const x0=beatX(Math.max(s,v0),view,W),x1=beatX(Math.min(e,v1),view,W);
  out.push([x0,pad+(pr.hi-n[2])/den*room,Math.max(minW,x1-x0-1),rh,i])}return out}
/* 드럼: 킥(36)=아래 줄, 스네어(38)=가운데, 하이햇(42)=위 줄, 그 밖 번호는 가운데. 칸 = 줄 높이에서 위아래 1px 뺀 막대 */
const drumRow=p=>p===36?0:p===42?2:1;
function drumRects(notes,view,W,H,o){o=o||{};const pad=o.pad==null?4:o.pad,minW=o.minW||2,v0=view.start*4,v1=v0+view.len*4,out=[];if(!notes||!(W>0)||!(H>0))return out;
 const rowH=(H-2*pad)/3,bh=Math.max(2,Math.min(rowH-2,10));
 for(let i=0;i<notes.length;i++){const n=notes[i],s=n[0];if(s+Math.max(n[1],0.1)<=v0||s>=v1)continue;const r=drumRow(n[2]),x=beatX(s,view,W);
  out.push([x,pad+(2-r)*rowH+(rowH-bh)/2,Math.max(minW,Math.min(beatX(s+Math.max(n[1],0.1),view,W)-x-1,12)),bh,i,r])}return out}
/* 파트가 지금 소리 나는가: 솔로가 하나라도 있으면 솔로인 파트만, 아니면 끄지 않은 파트. 믹서의 stAud 와 같은 규칙 */
const audible=(m,s,p)=>Object.values(s||{}).some(Boolean)?!!(s||{})[p]:!(m||{})[p];
/* ── 파형 피크 ──
   디코드된 버퍼 채널(Float32Array)들의 합을 block 샘플마다 최솟값·최댓값으로 줄인 층. 여러 번에 나눠 채울 수 있다(pyramidFill 이 maxBlocks 개씩).
   scale: 합에 곱함(스테레오 L·R 을 같이 넘기면 0.5). 가짜 값은 만들지 않는다: 채우지 못한 칸은 done 이전만 읽는다 */
function pyramidNew(n,block){block=Math.max(1,int(block,256));const nb=Math.ceil(Math.max(0,n)/block);return {block,n:Math.max(0,n),nb,min:new Float32Array(nb),max:new Float32Array(nb),done:0}}
function pyramidFill(p,chans,scale,maxBlocks){const end=Math.min(p.nb,p.done+Math.max(1,maxBlocks||p.nb)),sc=scale==null?1:scale,K=chans.length;
 for(let b=p.done;b<end;b++){const i0=b*p.block,i1=Math.min(p.n,i0+p.block);let lo=Infinity,hi=-Infinity;
  for(let i=i0;i<i1;i++){let s=0;for(let c=0;c<K;c++)s+=chans[c][i];s*=sc;if(s<lo)lo=s;if(s>hi)hi=s}
  p.min[b]=lo===Infinity?0:lo;p.max[b]=hi===-Infinity?0:hi}
 p.done=end;return p.done>=p.nb}
/* 열(cols)마다 [min,max]. sampleAt(i) = i번째 열 경계의 샘플 번호(0..cols). 오디오 길이 밖 열은 0·0 */
function peakCols(p,cols,sampleAt){const mn=new Float32Array(cols),mx=new Float32Array(cols);if(!p||!p.nb||p.done<p.nb)return {min:mn,max:mx,ok:false};
 for(let i=0;i<cols;i++){const s0=sampleAt(i),s1=Math.max(sampleAt(i+1),s0+1);if(s1<=0||s0>=p.n)continue;
  const b0=clamp(Math.floor(Math.max(0,s0)/p.block),0,p.nb-1),b1=clamp(Math.ceil(Math.min(p.n,s1)/p.block)-1,b0,p.nb-1);let lo=Infinity,hi=-Infinity;
  for(let b=b0;b<=b1;b++){if(p.min[b]<lo)lo=p.min[b];if(p.max[b]>hi)hi=p.max[b]}
  mn[i]=lo===Infinity?0:lo;mx[i]=hi===-Infinity?0:hi}
 return {min:mn,max:mx,ok:true}}
/* ── 분할 막대(위/아래): 값 = 위 칸 비율(%) ── */
const splitClamp=(v,min,max)=>{const a=min==null?20:min,b=max==null?80:max;v=Math.round(+v);return Number.isFinite(v)?clamp(v,a,b):a};
function splitFromY(y,top,height,min,max){return splitClamp(height>0?(y-top)/height*100:50,min,max)}
/* 키: ↑ = 위 칸을 줄임, ↓ = 늘림, Home/End = 최소/최대, PageUp/PageDown = 5배 걸음. 다른 키 null */
function splitKey(key,cur,step,min,max){step=step||2;min=min==null?20:min;max=max==null?80:max;
 const d={ArrowUp:-step,ArrowDown:step,PageUp:-step*5,PageDown:step*5}[key];if(d!=null)return splitClamp(cur+d,min,max);if(key==='Home')return min;if(key==='End')return max;return null}
const api={zoomLevels,viewRange,zoomTo,zoomStep,pageStart,pageBy,beatX,beatOfX,barOfX,playheadX,barRect,dragLoop,labelStep,density,pitchRange,noteRects,drumRow,drumRects,audible,pyramidNew,pyramidFill,peakCols,splitClamp,splitFromY,splitKey};
if(typeof module==='object'&&module.exports)module.exports=api;else root.Lanes=api;
})(typeof window!=='undefined'?window:globalThis);
