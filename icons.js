/* 아이콘 스프라이트 + 공유 툴팁 (4-B).
   아이콘: Lucide(ISC, 일부 Feather 유래 MIT) 24 격자 선 아이콘에서 쓰는 것만 인라인. 선 굵기·색은 CSS(.ic: stroke currentColor 1.75). 원문 라이선스는 vendor/LICENSE-lucide.txt.
   툴팁: role="tooltip" 요소 하나를 공유. 마우스는 400 ms 뒤, 키보드 초점은 즉시, Esc 로 닫힘, 툴팁 위로 마우스를 옮겨도 유지(WCAG 1.4.13). 이름은 title(괄호 뒤는 단축키 kbd) 또는 data-tip, aria-label 은 건드리지 않고 aria-describedby 만 보탠다 */
(function(root){
'use strict';
var P={
  'play':'<path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"/>',
  'pause':'<rect x="14" y="3" width="5" height="18" rx="1"/><rect x="5" y="3" width="5" height="18" rx="1"/>',
  'square':'<rect width="18" height="18" x="3" y="3" rx="2"/>',
  'skip-back':'<path d="M17.971 4.285A2 2 0 0 1 21 6v12a2 2 0 0 1-3.029 1.715l-9.997-5.998a2 2 0 0 1-.003-3.432z"/><path d="M3 20V4"/>',
  'skip-forward':'<path d="M21 4v16"/><path d="M6.029 4.285A2 2 0 0 0 3 6v12a2 2 0 0 0 3.029 1.715l9.997-5.998a2 2 0 0 0 .003-3.432z"/>',
  'circle':'<circle cx="12" cy="12" r="10"/>',
  'repeat':'<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  'timer':'<line x1="10" x2="14" y1="2" y2="2"/><line x1="12" x2="15" y1="14" y2="11"/><circle cx="12" cy="14" r="8"/>',
  'metronome':'<path d="M12 11.4V9.1"/><path d="m12 17 6.59-6.59"/><path d="m15.05 5.7-.218-.691a3 3 0 0 0-5.663 0L4.418 19.695A1 1 0 0 0 5.37 21h13.253a1 1 0 0 0 .951-1.31L18.45 16.2"/><circle cx="20" cy="9" r="2"/>',
  'mic':'<path d="M12 19v3"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><rect x="9" y="2" width="6" height="13" rx="3"/>',
  'volume-2':'<path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.364 18.364a9 9 0 0 0 0-12.728"/>',
  'settings':'<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/><circle cx="12" cy="12" r="3"/>',
  'circle-question-mark':'<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
  'sun':'<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
  'moon':'<path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/>',
  'upload':'<path d="M12 3v12"/><path d="m17 8-5-5-5 5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>',
  'download':'<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>',
  'pencil':'<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
  'trash-2':'<path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  'plus':'<path d="M5 12h14"/><path d="M12 5v14"/>',
  'printer':'<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>',
  'rotate-ccw':'<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  'undo-2':'<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11"/>',
  'redo-2':'<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5A5.5 5.5 0 0 0 4 14.5A5.5 5.5 0 0 0 9.5 20H13"/>',
  'x':'<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  'chevron-down':'<path d="m6 9 6 6 6-6"/>',
  'chevron-left':'<path d="m15 18-6-6 6-6"/>',
  'chevron-right':'<path d="m9 18 6-6-6-6"/>',
  'ellipsis':'<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  'chevron-up':'<path d="m18 15-6-6-6 6"/>',
  'house':'<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  'folder':'<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  'music':'<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  'guitar':'<path d="m11.9 12.1 4.514-4.514"/><path d="M20.1 2.3a1 1 0 0 0-1.4 0l-1.114 1.114A2 2 0 0 0 17 4.828v1.344a2 2 0 0 1-.586 1.414A2 2 0 0 1 17.828 7h1.344a2 2 0 0 0 1.414-.586L21.7 5.3a1 1 0 0 0 0-1.4z"/><path d="m6 16 2 2"/><path d="M8.23 9.85A3 3 0 0 1 11 8a5 5 0 0 1 5 5 3 3 0 0 1-1.85 2.77l-.92.38A2 2 0 0 0 12 18a4 4 0 0 1-4 4 6 6 0 0 1-6-6 4 4 0 0 1 4-4 2 2 0 0 0 1.85-1.23z"/>',
  'sliders-horizontal':'<path d="M10 5H3"/><path d="M12 19H3"/><path d="M14 3v4"/><path d="M16 17v4"/><path d="M21 12h-9"/><path d="M21 19h-5"/><path d="M21 5h-7"/><path d="M8 10v4"/><path d="M8 12H3"/>',
  'list-music':'<path d="M16 5H3"/><path d="M11 12H3"/><path d="M11 19H3"/><path d="M21 16V5"/><circle cx="18" cy="16" r="3"/>',
  'gauge':'<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
  'ear':'<path d="M6 8.5a6.5 6.5 0 1 1 13 0c0 6-6 6-6 10a3.5 3.5 0 1 1-7 0"/><path d="M15 8.5a2.5 2.5 0 0 0-5 0v1a2 2 0 1 1 0 4"/>',
  'info':'<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  'keyboard':'<path d="M10 8h.01"/><path d="M12 12h.01"/><path d="M14 8h.01"/><path d="M16 12h.01"/><path d="M18 8h.01"/><path d="M6 8h.01"/><path d="M7 16h10"/><path d="M8 12h.01"/><rect width="20" height="16" x="2" y="4" rx="2"/>',
  'lock':'<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  'panel-left':'<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/>',
  'drum':'<path d="m2 2 8 8"/><path d="m22 2-8 8"/><ellipse cx="12" cy="9" rx="10" ry="5"/><path d="M7 13.4v7.9"/><path d="M12 14v8"/><path d="M17 13.4v7.9"/><path d="M2 9v8a10 5 0 0 0 20 0V9"/>',
  'piano':'<path d="M18.5 8c-1.4 0-2.6-.8-3.2-2A6.87 6.87 0 0 0 2 9v11a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-8.5C22 9.6 20.4 8 18.5 8"/><path d="M2 14h20"/><path d="M6 14v4"/><path d="M10 14v4"/><path d="M14 14v4"/><path d="M18 14v4"/>',
  'mic-vocal':'<path d="m11 7.601-5.994 8.19a1 1 0 0 0 .1 1.298l.817.818a1 1 0 0 0 1.314.087L15.09 12"/><path d="M16.5 21.174C15.5 20.5 14.372 20 13 20c-2.058 0-3.928 2.356-6 2-2.072-.356-2.775-3.369-1.5-4.5"/><circle cx="16" cy="7" r="5"/>',
  'audio-waveform':'<path d="M2 13a2 2 0 0 0 2-2V7a2 2 0 0 1 4 0v13a2 2 0 0 0 4 0V4a2 2 0 0 1 4 0v13a2 2 0 0 0 4 0v-4a2 2 0 0 1 2-2"/>',
  'check':'<path d="M20 6 9 17l-5-5"/>'
};
var NS='http://www.w3.org/2000/svg';
function has(n){return Object.prototype.hasOwnProperty.call(P,n)}
function html(n,cls){return '<svg class="ic'+(cls?' '+cls:'')+'" aria-hidden="true" focusable="false"><use href="#i-'+n+'"/></svg>'}
function sprite(){
  var d=root.document;if(!d||!d.body)return null;
  var ex=d.getElementById('icoSprite');if(ex)return ex;
  var s='<svg id="icoSprite" xmlns="'+NS+'" width="0" height="0" aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0;overflow:hidden" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">';
  for(var k in P)s+='<symbol id="i-'+k+'" viewBox="0 0 24 24">'+P[k]+'</symbol>';
  s+='</svg>';
  d.body.insertAdjacentHTML('afterbegin',s);return d.getElementById('icoSprite')
}
/* 단추 안을 아이콘 하나로 바꾼다(글자 노드 0). 같은 아이콘이면 아무것도 안 함 */
function set(b,n,cls){
  var key=n+'|'+(cls||'');if(b.getAttribute('data-ic')===key&&b.firstElementChild&&!b.firstChild.nodeValue)return;
  b.innerHTML=html(n,cls);b.setAttribute('data-ic',key)
}
/* 재생 단추 하나 규칙: on(재생 중) = 정지 네모, 아니면 재생 삼각. 글자(▶ ■)는 쓰지 않는다 */
function setPlayIcon(b,on){set(b,on?'square':'play','fill')}

/* ---- 공유 툴팁 ---- */
var tip=null,cur=null,showT=0,hideT=0,DELAY=400;
function tipEl(){
  if(tip)return tip;var d=root.document;
  tip=d.createElement('div');tip.id='tipPop';tip.className='tipbox';tip.setAttribute('role','tooltip');tip.hidden=true;
  tip.addEventListener('pointerenter',function(){clearTimeout(hideT)});
  tip.addEventListener('pointerleave',function(){hide()});
  d.body.appendChild(tip);return tip
}
function parse(t){var m=/^(.*?)\s*\(\s*(.+?)\s*\)\s*$/.exec(t||'');return m?{name:m[1]||t,key:m[2]}:{name:t||'',key:''}}
function sel(t){return t&&t.closest?t.closest('[data-tip],.ibtn[title],.ibtn[data-title],.play[title],.play[data-title]'):null}
function textOf(b){
  var raw=b.getAttribute('data-tip')||b.getAttribute('title')||b.getAttribute('data-title')||b.getAttribute('aria-label')||'';
  return parse(raw)
}
function place(b){
  var t=tipEl(),r=b.getBoundingClientRect(),vw=root.innerWidth,vh=root.innerHeight;
  t.style.left='0px';t.style.top='0px';t.style.visibility='hidden';t.hidden=false;
  var w=t.offsetWidth,h=t.offsetHeight,x=r.left+r.width/2-w/2,y=r.top-h-8;
  if(b.getAttribute('data-tip-side')==='right'){x=r.right+8;y=r.top+r.height/2-h/2;if(x+w>vw-4)x=r.left-w-8}else if(y<4)y=r.bottom+8;
  if(y+h>vh-4)y=Math.max(4,vh-h-4);if(y<4)y=4;
  x=Math.max(4,Math.min(x,vw-w-4));
  t.style.left=Math.round(x)+'px';t.style.top=Math.round(y)+'px';t.style.visibility=''
}
function show(b){
  if(!b||!b.isConnected)return;clearTimeout(showT);clearTimeout(hideT);
  var o=textOf(b);if(!o.name)return;
  if(cur&&cur!==b)release();
  cur=b;
  /* 브라우저 기본 title 말풍선과 겹치지 않게 보이는 동안만 title 을 data-title 로 옮긴다 */
  if(b.hasAttribute('title')){b.setAttribute('data-title',b.getAttribute('title'));b.removeAttribute('title')}
  var t=tipEl();t.textContent='';var s=root.document.createElement('span');s.textContent=o.name;t.appendChild(s);
  if(o.key){var k=root.document.createElement('kbd');k.textContent=o.key;t.appendChild(k)}
  var prev=b.getAttribute('aria-describedby');b.setAttribute('data-prev-desc',prev==null?'\u0000':prev);
  b.setAttribute('aria-describedby',prev?prev+' tipPop':'tipPop');
  place(b)
}
function release(){
  var b=cur;if(!b)return;cur=null;
  if(b.hasAttribute('data-title')&&!b.hasAttribute('title')){b.setAttribute('title',b.getAttribute('data-title'))}b.removeAttribute('data-title');
  var p=b.getAttribute('data-prev-desc');b.removeAttribute('data-prev-desc');
  if(p==='\u0000'||p==null)b.removeAttribute('aria-describedby');else b.setAttribute('aria-describedby',p)
}
function hide(){clearTimeout(showT);clearTimeout(hideT);release();if(tip)tip.hidden=true}
function init(){
  var d=root.document;if(!d||init.done)return;init.done=true;
  d.addEventListener('pointerover',function(e){
    if(e.pointerType&&e.pointerType!=='mouse')return;
    var b=sel(e.target);if(!b){return}
    clearTimeout(hideT);if(b===cur)return;
    clearTimeout(showT);showT=setTimeout(function(){show(b)},DELAY)
  });
  d.addEventListener('pointerout',function(e){
    var b=sel(e.target);if(!b)return;
    var to=e.relatedTarget;if(to&&(b.contains(to)||(tip&&tip.contains(to))))return;
    clearTimeout(showT);clearTimeout(hideT);hideT=setTimeout(hide,120)
  });
  d.addEventListener('focusin',function(e){
    var b=sel(e.target);if(!b)return;
    var vis=true;try{vis=b.matches(':focus-visible')}catch(_){}
    if(vis)show(b)
  });
  d.addEventListener('focusout',function(e){if(sel(e.target)&&!(tip&&tip.matches(':hover')))hide()});
  d.addEventListener('keydown',function(e){if(e.key==='Escape'&&tip&&!tip.hidden)hide()},true);
  d.addEventListener('pointerdown',function(){hide()},true);
  root.addEventListener('scroll',function(){hide()},true);
  root.addEventListener('blur',function(){hide()})
}
function boot(){sprite();tipEl();init()}
root.Icons={names:function(){return Object.keys(P)},has:has,html:html,set:set,setPlayIcon:setPlayIcon,sprite:sprite,hideTip:hide,_tipShow:show};
if(root.document){if(root.document.body)boot();else root.document.addEventListener('DOMContentLoaded',boot)}
if(typeof module!=='undefined'&&module.exports)module.exports=root.Icons
})(typeof window!=='undefined'?window:globalThis);
