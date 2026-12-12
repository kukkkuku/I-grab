// 앱 안에서 사이트 보기 · 캡쳐하기
// 받아 온 HTML에서 사이트의 스크립트 · 입력 양식 · 자동 이동을 모두 빼고, 우리 코드(링크 알림 + 화면 캡쳐)만 넣어
// 샌드박스 iframe(srcdoc, allow-scripts만) 안에 보여 준다. 앱의 저장소 · 쿠키에는 닿지 못한다.
// 캡쳐는 iframe 안에서 modern-screenshot으로 그린다. 다른 사이트 그림은 이미지 변환 서비스 wsrv.nl을 거쳐 받아야
// 캔버스에 그릴 수 있다(CORS). 사이트 글꼴은 Google Fonts처럼 허락된 곳의 것만 담기고, 나머지는 기본 글꼴로 그려질 수 있다.
import shotLib from 'modern-screenshot/dist/index.js?raw'

export const MSG = 'dr-site'

// 캡쳐 도구는 기본 스타일을 재려고 안에 작은 iframe을 만드는데, 샌드박스(출처 없음) 안에서는 그 iframe을 열 수 없다.
// 그 단계를 건너뛰게 고친다(기본값 비교 없이 모든 스타일을 그대로 담아 조금 무거워질 뿐 그림은 같다).
const LIB_FRAME = 'const c=vt(r),u=c==null?void 0:c.contentWindow;'
const LIB = shotLib.includes(LIB_FRAME) ? shotLib.replace(LIB_FRAME, 'const c=null,u=null;') : shotLib

const DROP = 'script,noscript,iframe,frame,frameset,object,embed,applet,form,input,button,select,textarea,dialog,base,meta[http-equiv],link[rel=preload],link[rel=modulepreload],link[rel=prefetch],link[rel=prerender],video,audio,template'

// iframe 안에서 도는 우리 코드. 부모와는 postMessage로만 이야기한다.
const BRIDGE = `(function(){
var T='${MSG}';
function send(d){d.t=T;parent.postMessage(d,'*')}
document.addEventListener('click',function(e){var a=e.target&&e.target.closest?e.target.closest('a[href]'):null;if(!a)return;e.preventDefault();e.stopPropagation();send({k:'link',href:a.href})},true);
function toData(b){return new Promise(function(r,j){var f=new FileReader();f.onload=function(){r(f.result)};f.onerror=j;f.readAsDataURL(b)})}
function viaProxy(u){
  if(/^data:|^blob:/.test(u))return Promise.resolve(false);
  if(/^https:\\/\\/fonts\\.gstatic\\.com\\//.test(u))return Promise.resolve(false);
  return fetch('https://wsrv.nl/?url='+encodeURIComponent(u)).then(function(r){if(!r.ok)throw 0;return r.blob()}).then(toData).catch(function(){return false});
}
window.addEventListener('message',function(e){
  var d=e.data;if(!d||d.t!==T||d.k!=='capture')return;
  var M=window.modernScreenshot;if(!M){send({k:'shot-err',id:d.id,msg:'캡쳐 도구를 불러오지 못했어요.'});return}
  var de=document.documentElement,full=d.mode==='full',sc=d.scale||2;
  var W=de.clientWidth||innerWidth,y=full?0:(scrollY||de.scrollTop||0);
  // 보이는 화면: 맨 위부터 화면 아래 끝까지 그린 뒤 보이는 부분만 잘라 낸다
  var H=full?Math.min(de.scrollHeight,d.maxH||12000):Math.min(de.scrollHeight,y+innerHeight);
  var opt={width:W,height:H,scale:sc,backgroundColor:getComputedStyle(document.body).backgroundColor||'#fff',fetchFn:viaProxy,fetch:{requestInit:{cache:'force-cache'}},timeout:20000};
  M.domToCanvas(de,opt).then(function(c){
    if(!full&&y>0){var o=document.createElement('canvas'),vh=Math.round(Math.min(innerHeight,H-y)*sc);o.width=c.width;o.height=vh;o.getContext('2d').drawImage(c,0,Math.round(y*sc),c.width,vh,0,0,c.width,vh);c=o}
    send({k:'shot',id:d.id,url:c.toDataURL('image/jpeg',0.9),w:c.width,h:c.height});
  }).catch(function(er){send({k:'shot-err',id:d.id,msg:String(er&&er.message||er)})});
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

/** 받은 HTML을 걸러 iframe srcdoc으로 쓸 문서로 만든다 */
export function siteDoc(html: string, pageUrl: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  doc.querySelectorAll(DROP).forEach((n) => n.remove())
  doc.querySelectorAll('*').forEach((el) => {
    for (const at of [...el.attributes]) {
      const n = at.name.toLowerCase()
      if (n.startsWith('on') || n === 'srcdoc' || n === 'ping' || n === 'formaction') el.removeAttribute(at.name)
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
  csp.setAttribute('content', "default-src 'none'; img-src https: http: data: blob:; style-src https: 'unsafe-inline'; font-src https: data:; connect-src https://wsrv.nl https://fonts.gstatic.com https://fonts.googleapis.com; script-src 'unsafe-inline'; frame-src 'none'")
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
