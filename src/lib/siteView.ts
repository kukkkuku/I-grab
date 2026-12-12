// 앱 안에서 사이트 보기 · 캡쳐하기
// 받아 온 HTML에서 사이트의 스크립트 · 입력 양식 · 자동 이동을 모두 빼고, 우리 코드(링크 알림 + 화면 캡쳐)만 넣어
// 샌드박스 iframe(srcdoc, allow-scripts만) 안에 보여 준다. 앱의 저장소 · 쿠키에는 닿지 못한다.
// 캡쳐는 iframe 안에서 modern-screenshot으로 그린다. 다른 사이트 그림은 이미지 변환 서비스 wsrv.nl을 거쳐 받아야
// 캔버스에 그릴 수 있다(CORS). 사이트 글꼴은 Google Fonts처럼 허락된 곳의 것만 담기고, 나머지는 기본 글꼴로 그려질 수 있다.
import shotLib from 'modern-screenshot/dist/index.js?raw'

export const MSG = 'dr-site'

// 캡쳐 도구는 「아무 꾸밈 없는 기본 스타일」을 재려고 작은 iframe을 만드는데, 샌드박스(출처 없음) 안에서는 그 iframe을 열 수 없다.
// 대신 우리가 만든 그림자 칸(shadow DOM, 사이트 스타일이 닿지 않음)에서 재도록 바꾼다. 기본값과 같은 스타일을 빼야
// 그림이 가벼워져 아이폰에서도 빨리 찍힌다.
const LIB_FRAME = 'const c=vt(r),u=c==null?void 0:c.contentWindow;if(!u)return new Map;const l=u==null?void 0:u.document;'
const LIB_FIX = 'const u=window.__drDefWin&&window.__drDefWin();if(!u)return new Map;const l=u.document;'
const LIB = shotLib.includes(LIB_FRAME) ? shotLib.replace(LIB_FRAME, LIB_FIX) : shotLib

const DROP = 'script,noscript,iframe,frame,frameset,object,embed,applet,form,input,button,select,textarea,dialog,base,meta[http-equiv],link[rel=preload],link[rel=modulepreload],link[rel=prefetch],link[rel=prerender],video,audio,template'

// iframe 안에서 도는 우리 코드. 부모와는 postMessage로만 이야기한다.
const BRIDGE = `(function(){
var T='${MSG}',mode='';
function send(d){d.t=T;parent.postMessage(d,'*')}
// 그림 고르기: 누른 자리 아래의 그림(img · 배경 그림)을 찾는다. 위에 덮인 투명한 칸이 있어도 아래까지 본다
function bgUrl(el){var b=getComputedStyle(el).backgroundImage;var m=b&&/url\\(["']?([^"')]+)["']?\\)/.exec(b);return m?m[1]:''}
function findImage(x,y){
  var list=document.elementsFromPoint?document.elementsFromPoint(x,y):[];
  for(var i=0;i<list.length;i++){var el=list[i];
    if(el.tagName==='IMG'&&(el.currentSrc||el.src))return {el:el,src:el.currentSrc||el.src};
    if(el.tagName==='svg'||el.tagName==='SVG')continue;
    var u=bgUrl(el);if(u&&!/^data:image\\/svg/.test(u))return {el:el,src:new URL(u,document.baseURI).href};
  }
  // 누를 수 없게 막힌 그림(pointer-events:none)은 위 목록에 안 나오므로, 그 자리를 덮는 그림 중 가장 작은 것을 찾는다
  var best=null,area=1e12,all=document.querySelectorAll('img,picture,[style*="background"],div,figure,span,a');
  for(var j=0;j<all.length&&j<6000;j++){var e2=all[j],r=e2.getBoundingClientRect();
    if(r.width<8||r.height<8||x<r.left||x>r.right||y<r.top||y>r.bottom)continue;
    var s2=e2.tagName==='IMG'?(e2.currentSrc||e2.src):bgUrl(e2);
    if(!s2||/^data:image\\/svg/.test(s2))continue;
    if(r.width*r.height<area){area=r.width*r.height;best={el:e2,src:new URL(s2,document.baseURI).href}}
  }
  return best;
}
var flash=document.createElement('div');flash.style.cssText='position:absolute;pointer-events:none;z-index:2147483647;outline:4px solid #c4532f;outline-offset:-2px;background:rgba(196,83,47,.18);border-radius:4px;display:none';
document.documentElement.appendChild(flash);
function show(el){var r=el.getBoundingClientRect();flash.style.left=(r.left+scrollX)+'px';flash.style.top=(r.top+scrollY)+'px';flash.style.width=r.width+'px';flash.style.height=r.height+'px';flash.style.display='block';setTimeout(function(){flash.style.display='none'},700)}
document.addEventListener('click',function(e){
  if(mode==='pick'){
    e.preventDefault();e.stopPropagation();
    var hit=findImage(e.clientX,e.clientY);
    if(!hit){
      // 그림 파일을 못 찾으면 그 자리의 칸(40px 넘는 가장 작은 요소)을 찍도록 알려 준다
      var els=document.elementsFromPoint?document.elementsFromPoint(e.clientX,e.clientY):[],box=null;
      for(var k=0;k<els.length;k++){var rr=els[k].getBoundingClientRect();if(rr.width>=40&&rr.height>=40&&els[k]!==document.body&&els[k]!==document.documentElement){box=rr;break}}
      if(box){show(els[k]);send({k:'pick-box',rect:{x:Math.max(0,box.left),y:Math.max(0,box.top),w:Math.min(box.width,innerWidth),h:Math.min(box.height,innerHeight)},tags:els.slice(0,6).map(function(x){return x.tagName}).join(',')})}
      else send({k:'pick-none'});
      return;
    }
    show(hit.el);var r=hit.el.getBoundingClientRect();
    send({k:'pick',src:hit.src,rect:{x:r.left,y:r.top,w:r.width,h:r.height}});return;
  }
  var a=e.target&&e.target.closest?e.target.closest('a[href]'):null;if(!a)return;e.preventDefault();e.stopPropagation();send({k:'link',href:a.href})
},true);
var defWin=null;
window.__drDefWin=function(){
  if(defWin)return defWin;
  var host=document.createElement('div');host.style.cssText='all:initial;position:absolute;left:-99999px;top:0;width:800px;';
  document.documentElement.appendChild(host);
  var root=host.attachShadow({mode:'open'}),box=document.createElement('div');box.style.cssText='all:initial;display:block;';root.appendChild(box);
  defWin={document:{createElement:function(n){return document.createElement(n)},createElementNS:function(a,n){return document.createElementNS(a,n)},body:box},getComputedStyle:function(el,p){return getComputedStyle(el,p)}};
  return defWin;
};
function toData(b){return new Promise(function(r,j){var f=new FileReader();f.onload=function(){r(f.result)};f.onerror=j;f.readAsDataURL(b)})}
function viaProxy(u){
  if(/^data:|^blob:/.test(u))return Promise.resolve(false);
  if(/^https:\\/\\/fonts\\.gstatic\\.com\\//.test(u))return Promise.resolve(false);
  function get(x){return fetch(x).then(function(r){if(!r.ok)throw 0;return r.blob()}).then(function(b){if(!b.size||!/^image\\//.test(b.type))throw 0;return toData(b)})}
  // 그림 변환 서비스 → 안 되면 그 사이트에서 바로(허락하는 사이트만)
  return get('https://wsrv.nl/?url='+encodeURIComponent(u)).catch(function(){return get(u)}).catch(function(){return false});
}
window.addEventListener('message',function(e){
  var d=e.data;if(!d||d.t!==T)return;
  if(d.k==='mode'){mode=d.mode||'';document.documentElement.style.cursor=mode==='pick'?'crosshair':'';return}
  if(d.k!=='capture')return;
  var M=window.modernScreenshot;if(!M){send({k:'shot-err',id:d.id,msg:'캡쳐 도구를 불러오지 못했어요.'});return}
  var de=document.documentElement,sc=d.scale||2,sy=scrollY||de.scrollTop||0;
  var W=de.clientWidth||innerWidth;
  // 자를 칸(페이지 좌표). full = 페이지 전체, view = 보이는 화면, region = 화면에서 고른 칸
  var cut;
  if(d.mode==='full')cut={x:0,y:0,w:W,h:Math.min(de.scrollHeight,d.maxH||12000)};
  else if(d.mode==='region'&&d.rect)cut={x:Math.max(0,d.rect.x),y:sy+Math.max(0,d.rect.y),w:Math.min(d.rect.w,W),h:d.rect.h};
  else cut={x:0,y:sy,w:W,h:innerHeight};
  // 맨 위부터 자를 칸 아래 끝까지 그린 뒤 잘라 낸다
  var H=Math.min(de.scrollHeight,cut.y+cut.h);cut.h=Math.max(1,Math.min(cut.h,H-cut.y));
  var top0=cut.y-60,bot0=cut.y+cut.h+60;
  // 찍을 칸과 겹치는 그림만 받고(나머지는 빈 그림으로 대신), 자리 배치는 그대로 둬서 빨리 찍는다
  var need={},far={};
  var cand=document.querySelectorAll('img,[style*="background"],div,section,figure,a,span,li');
  for(var q=0;q<cand.length&&q<8000;q++){var el=cand[q],rc=el.getBoundingClientRect(),tt=rc.top+sy;
    var out=!rc.height||tt+rc.height<top0||tt>bot0,bag=out?far:need;
    if(el.tagName==='IMG'){if(el.currentSrc)bag[el.currentSrc]=1;if(el.src)bag[el.src]=1}
    else if(!out){var bu=bgUrl(el);if(bu)need[new URL(bu,document.baseURI).href]=1}}
  var BLANK='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  var fetchSome=function(u){if(/^data:|^blob:/.test(u))return Promise.resolve(false);if(/^https:\\/\\/fonts\\.gstatic\\.com\\//.test(u))return Promise.resolve(false);if(far[u]&&!need[u])return Promise.resolve(BLANK);return viaProxy(u)};
  var opt={progress:function(a,b){send({k:'progress',id:d.id,a:a,b:b})},width:W,height:H,scale:sc,backgroundColor:getComputedStyle(document.body).backgroundColor||'#fff',fetchFn:fetchSome,fetch:{requestInit:{cache:'force-cache'}},timeout:20000};
  // 찍을 칸 안의 그림은 미리 받아 그 자리에 넣어 둔다(캡쳐 도구가 다른 사이트 그림을 직접 못 받는 경우가 있어서)
  var swapped=[],imgs=[].slice.call(document.images).filter(function(im){var rc=im.getBoundingClientRect(),tt=rc.top+sy;return rc.height&&!(tt+rc.height<top0||tt>bot0)&&!/^data:/.test(im.currentSrc||im.src)});
  function restore(){swapped.forEach(function(x){if(x.src!==null)x.el.setAttribute("src",x.src);if(x.set!==null)x.el.setAttribute('srcset',x.set)})}
  Promise.all(imgs.map(function(im){var u=im.currentSrc||im.src;return viaProxy(u).then(function(data){if(!data)return;swapped.push({el:im,src:im.getAttribute('src'),set:im.getAttribute('srcset')});im.removeAttribute('srcset');im.src=data;return im.decode?im.decode().catch(function(){}):null})}).map(function(pr){return Promise.race([pr,new Promise(function(r){setTimeout(r,8000)})])})).then(function(){
    return M.domToCanvas(de,opt)}).then(function(c){restore();
    if(cut.x||cut.y||cut.w!==W||cut.h!==H){var o=document.createElement('canvas');o.width=Math.round(cut.w*sc);o.height=Math.round(cut.h*sc);o.getContext('2d').drawImage(c,Math.round(cut.x*sc),Math.round(cut.y*sc),o.width,o.height,0,0,o.width,o.height);c=o}
    send({k:'shot',id:d.id,url:c.toDataURL('image/jpeg',0.9),w:c.width,h:c.height});
  }).catch(function(er){restore();send({k:'shot-err',id:d.id,msg:String(er&&er.message||er)})});
});
send({k:'ready',title:document.title||''});
})();`

function abs(v: string | null, base: string): string | null {
  if (!v) return null
  try {
    const u = new URL(v.trim(), base)
    return /^https?:$/.test(u.protocol) ? u.href : null
  } catch {
    return null
  }
}

function unblurWix(u: string): string {
  return u.replace(/\/v1\/fill\/([^/]+)\//, (_m, p: string) => {
    const k = 4
    const q = p
      .split(',')
      .filter((x) => !/^blur_\d+$/.test(x))
      .map((x) => (/^[wh]_\d+$/.test(x) ? `${x[0]}_${Math.min(2400, Number(x.slice(2)) * k)}` : x))
      .join(',')
    return `/v1/fill/${q}/`
  })
}

/** React 스트리밍으로 그린 사이트(Next.js 등): 내용이 <div hidden id="S:0">에 담겨 있고, 사이트 스크립트($RC)가
 *  그것을 자리(<template id="B:0">)로 옮긴다. 스크립트를 빼면 화면이 비므로 그 일을 여기서 대신 한다. */
function revealStreamed(doc: Document) {
  const pairs: [string, string][] = []
  doc.querySelectorAll('script').forEach((sc) => {
    const re = /\$R[CX]?\(\s*"([^"]+)"\s*,\s*"([^"]+)"/g
    let m: RegExpExecArray | null
    while ((m = re.exec(sc.textContent || ''))) pairs.push([m[1], m[2]])
  })
  // 짝을 못 찾으면 같은 번호끼리(B:3 ↔ S:3)
  doc.querySelectorAll('div[hidden][id^="S:"]').forEach((d) => {
    if (!pairs.some((p) => p[1] === d.id)) pairs.push(['B:' + d.id.slice(2), d.id])
  })
  for (const [b, sid] of pairs) {
    const src = doc.getElementById(sid)
    const ph = doc.getElementById(b)
    if (!src || !ph) continue
    // 자리 표시 뒤의 임시 화면(로딩 뼈대)을 「/$」 주석까지 지운다
    const parent = ph.parentNode
    if (!parent) continue
    let n: ChildNode | null = ph.nextSibling
    while (n && !(n.nodeType === 8 && (n as Comment).data === '/$')) {
      const next: ChildNode | null = n.nextSibling
      n.remove()
      n = next
    }
    const frag = doc.createDocumentFragment()
    while (src.firstChild) frag.appendChild(src.firstChild)
    parent.replaceChild(frag, ph)
    src.remove()
  }
  // 아직 남은 스트리밍 덩어리는 그냥 보이게
  doc.querySelectorAll('div[hidden][id^="S:"]').forEach((d) => d.removeAttribute('hidden'))
}

/** 받은 HTML을 걸러 iframe srcdoc으로 쓸 문서로 만든다 */
export function siteDoc(html: string, pageUrl: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  revealStreamed(doc)
  // 스크립트가 없을 때 쓰라고 둔 내용(<noscript>)은 우리 화면에 맞으므로 꺼내 쓴다
  doc.querySelectorAll('noscript').forEach((n) => {
    const tmp = doc.createElement('template')
    tmp.innerHTML = n.innerHTML
    n.replaceWith(tmp.content)
  })
  // 스크립트로 나중에 붙이던 스타일(preload → stylesheet, media=print → all)을 바로 붙인다
  doc.querySelectorAll('link[rel=preload][as=style]').forEach((l) => l.setAttribute('rel', 'stylesheet'))
  doc.querySelectorAll('link[rel=stylesheet][media=print][onload]').forEach((l) => l.setAttribute('media', 'all'))
  doc.querySelectorAll(DROP).forEach((n) => n.remove())
  doc.querySelectorAll('*').forEach((el) => {
    for (const at of [...el.attributes]) {
      const n = at.name.toLowerCase()
      if (n.startsWith('on') || n === 'srcdoc' || n === 'ping' || n === 'formaction') el.removeAttribute(at.name)
    }
    // 스크립트가 나타나게 할 예정이던 요소(opacity:0 · visibility:hidden 으로 시작하는 등장 효과)는 바로 보이게
    const style = el.getAttribute('style')
    if (style && /opacity\s*:\s*0(?![.\d])|visibility\s*:\s*hidden/i.test(style)) {
      el.setAttribute(
        'style',
        style
          .replace(/opacity\s*:\s*0(?![.\d])/gi, 'opacity:1')
          .replace(/visibility\s*:\s*hidden/gi, 'visibility:visible')
          .replace(/transform\s*:[^;]+/gi, 'transform:none')
          .replace(/filter\s*:\s*blur\([^)]*\)/gi, 'filter:none'),
      )
    }
    if (el.tagName === 'IMG') {
      // 늦게 읽는 그림(data-src 등)은 바로 보이게
      const lazy = el.getAttribute('data-src') || el.getAttribute('data-lazy-src') || el.getAttribute('data-original')
      const cur = el.getAttribute('src')
      if (lazy && (!cur || /^data:/i.test(cur))) el.setAttribute('src', lazy)
      const ls = el.getAttribute('data-srcset')
      if (ls && !el.getAttribute('srcset')) el.setAttribute('srcset', ls)
      el.removeAttribute('loading')
      el.setAttribute('referrerpolicy', 'no-referrer')
      // Wix: 처음엔 흐린 작은 그림을 두고 스크립트가 선명한 그림으로 바꾼다 → 선명하고 큰 그림 주소로
      const ws = el.getAttribute('src') || ''
      if (/wixstatic\.com\/media\//.test(ws) && /\/v1\/fill\//.test(ws)) el.setAttribute('src', unblurWix(ws))
    }
    if (el.tagName === 'A') {
      const h = abs(el.getAttribute('href'), pageUrl)
      if (h) el.setAttribute('href', h)
      else el.removeAttribute('href')
      el.removeAttribute('target')
    }
    // Google Fonts 스타일은 CORS를 허락하므로 crossorigin을 붙여 캡쳐에 글꼴이 담기게 한다
    if (el.tagName === 'LINK' && /fonts\.googleapis\.com/.test(el.getAttribute('href') || '')) el.setAttribute('crossorigin', 'anonymous')
    for (const a of ['src', 'srcset', 'poster', 'href']) {
      const v = el.getAttribute(a)
      if (v && /^\s*(javascript|vbscript):/i.test(v)) el.removeAttribute(a)
    }
  })
  const head = doc.head ?? doc.documentElement
  const csp = doc.createElement('meta')
  csp.setAttribute('http-equiv', 'Content-Security-Policy')
  // 사이트 코드는 막고(스크립트는 우리 코드만), 그림 · 글꼴 · 스타일은 받게. 연결은 그림 변환 서비스와 Google 글꼴만
  csp.setAttribute('content', "default-src 'none'; img-src https: http: data: blob:; style-src https: 'unsafe-inline'; font-src https: data:; connect-src https:; script-src 'unsafe-inline'; frame-src 'none'")
  head.prepend(csp)
  const meta = doc.createElement('meta')
  meta.setAttribute('name', 'viewport')
  meta.setAttribute('content', 'width=device-width, initial-scale=1')
  head.prepend(meta)
  const baseEl = doc.createElement('base')
  baseEl.setAttribute('href', pageUrl)
  head.prepend(baseEl)
  const st = doc.createElement('style')
  st.textContent = 'html,body{max-width:100%;overflow-x:hidden}img,video{max-width:100%;height:auto}a{cursor:pointer}'
  head.append(st)
  const lib = doc.createElement('script')
  lib.textContent = LIB
  const sc = doc.createElement('script')
  sc.textContent = BRIDGE
  doc.body?.append(lib, sc)
  return `<!doctype html>${doc.documentElement.outerHTML}`
}
