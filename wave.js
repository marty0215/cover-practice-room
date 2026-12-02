/* 테이크 파형·마이크 레벨의 순수 계산(6-C). DOM·캔버스·오디오 장치 없음: 디코드된 채널 데이터(Float32Array) → 칸 N개의 min/max 피크, 그리기 폭에 맞춘 합치기, RMS → 12칸 레벨.
   - peaks(data,n)       한 번에 계산. 칸 i 는 표본 [floor(i·len/n), floor((i+1)·len/n)) 의 최소·최대. n 이 길이보다 크면 한 표본이 여러 칸에 같은 값으로 나온다. 빈 데이터·무음은 0.
   - peaksAsync(data,n)  같은 결과를 나눠 계산한다(한 조각 chunk 표본씩, 조각 사이에 yieldFn 으로 양보). 긴 녹음에서 롱태스크를 피한다.
   - fit(pk,w)           피크 칸 수를 그리기 폭 w 로 맞춘다(칸이 더 많으면 합쳐 min/max, 더 적으면 가까운 칸을 반복).
   - rms(buf)·cells(rms,n) 마이크 입력 레벨: RMS → dBFS → n 칸(−60 dB 이하 0칸, 0 dB 이면 n칸). 신호 기반 표시일 뿐 음량 평가가 아니다. */
(function(root){
'use strict';
const fin=x=>x===x&&x!==Infinity&&x!==-Infinity;
function blank(n){return {n,min:new Float32Array(n),max:new Float32Array(n)}}
function binRange(i,n,len){const a=Math.floor(i*len/n);let b=Math.floor((i+1)*len/n);if(b<=a)b=a+1;if(a>=len)return [Math.max(0,len-1),len];return [a,Math.min(len,b)]}
function peakBin(data,a,b){let lo=Infinity,hi=-Infinity;for(let k=a;k<b;k++){const v=data[k];if(!fin(v))continue;if(v<lo)lo=v;if(v>hi)hi=v}
 return lo===Infinity?[0,0]:[lo,hi]}
function peaks(data,n){n=Math.max(1,Math.floor(+n)||1);const pk=blank(n),len=data&&data.length?data.length:0;if(!len)return pk;
 for(let i=0;i<n;i++){const [a,b]=binRange(i,n,len),[lo,hi]=peakBin(data,a,b);pk.min[i]=lo;pk.max[i]=hi}return pk}
/* 나눠 계산: 한 조각에 표본 chunk 개(기본 262144)까지만 훑고 다음 조각으로 양보한다. 결과는 peaks() 와 같다 */
async function peaksAsync(data,n,o){o=o||{};n=Math.max(1,Math.floor(+n)||1);const pk=blank(n),len=data&&data.length?data.length:0,chunk=Math.max(1024,Math.floor(o.chunk)||262144),
  yf=typeof o.yieldFn==='function'?o.yieldFn:()=>new Promise(r=>setTimeout(r,0));if(!len)return pk;
 let work=0,yields=0;
 for(let i=0;i<n;i++){const [a,b]=binRange(i,n,len),[lo,hi]=peakBin(data,a,b);pk.min[i]=lo;pk.max[i]=hi;work+=b-a;
  if(work>=chunk&&i<n-1){work=0;yields++;await yf();if(o.cancel&&o.cancel())return null}}
 pk.yields=yields;return pk}
/* 가장 큰 절댓값(0..1+) */
function absMax(pk){let m=0;for(let i=0;i<pk.n;i++){const a=Math.max(Math.abs(pk.min[i]),Math.abs(pk.max[i]));if(a>m)m=a}return m}
function fit(pk,w){w=Math.max(1,Math.floor(+w)||1);const out=blank(w);if(!pk||!pk.n)return out;
 for(let x=0;x<w;x++){const a=Math.floor(x*pk.n/w);let b=Math.floor((x+1)*pk.n/w);if(b<=a)b=a+1;if(a>=pk.n){out.min[x]=pk.min[pk.n-1];out.max[x]=pk.max[pk.n-1];continue}
  let lo=Infinity,hi=-Infinity;for(let k=a;k<Math.min(pk.n,b);k++){if(pk.min[k]<lo)lo=pk.min[k];if(pk.max[k]>hi)hi=pk.max[k]}out.min[x]=lo;out.max[x]=hi}
 return out}
/* 그리기용 세로 선분: 높이 h 의 캔버스에서 x 칸마다 [위 y, 아래 y]. 가운데 줄(h/2)에서 위로 max, 아래로 min. 소리가 없어도 최소 1px */
function bars(pk,w,h){const f=fit(pk,w),mid=h/2,out=[];for(let x=0;x<f.n;x++){const t=mid-Math.min(1,Math.max(0,f.max[x]))*mid,b=mid-Math.max(-1,Math.min(0,f.min[x]))*mid;out.push([x,Math.min(t,mid-.5),Math.max(b,mid+.5)])}return out}
/* 마이크 레벨 */
function rms(buf){if(!buf||!buf.length)return 0;let s=0,n=0;for(let i=0;i<buf.length;i++){const v=buf[i];if(!fin(v))continue;s+=v*v;n++}return n?Math.sqrt(s/n):0}
const DB_FLOOR=-60;
const dbOf=r=>r>0?20*Math.log10(r):-Infinity;
function cells(r,n){n=Math.max(1,Math.floor(+n)||12);if(!(r>0))return 0;const d=dbOf(r);if(!(d>DB_FLOOR))return 0;return Math.max(0,Math.min(n,Math.ceil((d-DB_FLOOR)/(-DB_FLOOR)*n)))}
const api={peaks,peaksAsync,absMax,fit,bars,rms,dbOf,cells,DB_FLOOR};
if(typeof module==='object'&&module.exports)module.exports=api;else root.Wave=api;
})(typeof window!=='undefined'?window:globalThis);
