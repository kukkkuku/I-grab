package com.kukkkuku.igrab

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Rect
import android.os.Message
import android.view.GestureDetector
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.graphics.createBitmap
import androidx.core.graphics.get
import androidx.core.graphics.scale
import androidx.core.net.toUri
import androidx.webkit.ScriptHandler
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import kotlinx.coroutines.suspendCancellableCoroutine
import org.json.JSONObject
import org.json.JSONTokener
import kotlin.coroutines.resume
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** 누른 자리에서 찾은 그림: 주소, 뒤에 깔린 색, 화면 속 자리 */
class Picked(val src: String, val back: Int, val rect: Rect)

/** 앱 안 브라우저의 WebView와 상태(뒤로 가기 · 주소 · 불러오는 중) */
@SuppressLint("SetJavaScriptEnabled", "ClickableViewAccessibility")
class WebStore(private val context: Context) {
    val web = WebView(context)
    val host = FrameLayout(context).apply { addView(web, FrameLayout.LayoutParams(-1, -1)) }
    var url by mutableStateOf("")
        private set
    var canGoBack by mutableStateOf(false)
        private set
    var loading by mutableStateOf(false)
        private set
    var desktop by mutableStateOf(false)
        private set
    /** 사이트가 연 로그인 창. 원래 화면을 그대로 둬야 로그인 결과가 돌아온다 */
    var popup by mutableStateOf<WebView?>(null)
        private set
    var popupHost by mutableStateOf("")
        private set
    /** 구글 로그인 화면이 열렸다. 구글은 앱 안 화면에서의 로그인을 막으므로 다른 방법을 안내한다 */
    var googleLogin by mutableStateOf(false)
    private var googleTold = false

    /** 「그림 고르기」가 켜져 있을 때 누른 자리 */
    var onPick: (Float, Float) -> Unit = { _, _ -> }
    /** 언제든 꾹 누른 자리 */
    var onLongPress: (Float, Float) -> Unit = { _, _ -> }
    var picking = false
        set(v) { field = v; syncPicking() }
    private var holding = false
    private var x = 0f
    private var y = 0f
    /** 핀터레스트는 휴대폰이라고 알리면 앱 설치 · 가입 창이 막아서 늘 PC라고 알린다 */
    private var alwaysPC = false
    private var scripts = listOf<ScriptHandler>()
    private var startScript = ""

    // 「; wv」와 「Version/4.0」은 앱 속 화면이라는 표시다. 여기는 주소를 직접 여는 브라우저이므로 크롬과 같은 이름을 쓴다
    private val phoneAgent = WebSettings.getDefaultUserAgent(context).replace("; wv", "").replace(Regex("""Version/\S+ """), "")
    private val pcAgent = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) " + (Regex("""Chrome/\S+""").find(phoneAgent)?.value ?: "Chrome/140.0.0.0") + " Safari/537.36"

    init {
        setUp(web)
        web.settings.setSupportMultipleWindows(true)
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                // 고르는 동안에는 링크로 이동하지 않는다
                if ((picking || holding) && request.hasGesture()) return true
                return notWeb(request)
            }
            override fun onPageStarted(view: WebView, u: String, favicon: Bitmap?) {
                loading = true
                url = u
                tellGoogle(u)
                if (scripts.isEmpty()) web.evaluateJavascript(startScript, null)
                syncPicking()
            }
            override fun onPageFinished(view: WebView, u: String) { loading = false; syncPicking() }
            override fun doUpdateVisitedHistory(view: WebView, u: String, isReload: Boolean) { url = u; canGoBack = web.canGoBack() }
        }
        web.webChromeClient = object : WebChromeClient() {
            // 로그인 창처럼 작은 창으로 연 것은 따로 띄우고, 그냥 새 창 링크(target=_blank)는 같은 화면에서 연다
            override fun onCreateWindow(view: WebView, isDialog: Boolean, isUserGesture: Boolean, resultMsg: Message): Boolean {
                if (picking || holding) return false
                val w = WebView(context)
                if (isDialog) openPopup(w) else w.webViewClient = object : WebViewClient() {
                    private var sent = false
                    private fun pass(u: String) {
                        if (sent || u == "about:blank") return
                        sent = true
                        web.loadUrl(u)
                        w.post { w.stopLoading(); w.destroy() }
                    }
                    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean { pass(request.url.toString()); return true }
                    override fun onPageStarted(view: WebView, u: String, favicon: Bitmap?) = pass(u)
                }
                (resultMsg.obj as WebView.WebViewTransport).webView = w
                resultMsg.sendToTarget()
                return true
            }
        }
        val taps = GestureDetector(context, object : GestureDetector.SimpleOnGestureListener() {
            override fun onSingleTapUp(e: MotionEvent): Boolean { if (picking) onPick(e.x, e.y); return false }
        })
        web.setOnTouchListener { _, e ->
            x = e.x; y = e.y
            taps.onTouchEvent(e)
            if (e.actionMasked == MotionEvent.ACTION_UP || e.actionMasked == MotionEvent.ACTION_CANCEL) {
                // 손을 뗀 직후의 누르기까지 막고 나서 푼다
                if (holding) web.postDelayed({ holding = false; syncPicking() }, 500)
            }
            false
        }
        web.setOnLongClickListener {
            // 글 쓰는 칸은 붙여넣기 메뉴가 떠야 하므로 그대로 둔다
            if (web.hitTestResult.type == WebView.HitTestResult.EDIT_TEXT_TYPE) return@setOnLongClickListener false
            if (!picking) { holding = true; syncPicking(); onLongPress(x, y) }
            true
        }
    }

    private fun setUp(w: WebView) {
        w.isHapticFeedbackEnabled = false
        w.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            useWideViewPort = true
            loadWithOverviewMode = true
            setSupportZoom(true)
            builtInZoomControls = true
            displayZoomControls = false
            allowFileAccess = false
            allowContentAccess = false
            userAgentString = phoneAgent
        }
        // 「구글로 계속하기」 같은 로그인은 다른 주소의 쿠키를 써야 이어진다
        CookieManager.getInstance().setAcceptThirdPartyCookies(w, true)
    }

    /** 앱 전용 링크(intent: · market: 등)는 열지 않는다 */
    private fun notWeb(r: WebResourceRequest): Boolean = r.url.scheme !in setOf("http", "https", "about", "blob", "data", "javascript")

    private fun openPopup(w: WebView) {
        closePopup()
        setUp(w)
        w.settings.userAgentString = web.settings.userAgentString
        w.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = notWeb(request)
            override fun onPageStarted(view: WebView, u: String, favicon: Bitmap?) { popupHost = u.toUri().host.orEmpty(); tellGoogle(u) }
        }
        w.webChromeClient = object : WebChromeClient() {
            override fun onCloseWindow(window: WebView) = closePopup()
        }
        popupHost = ""
        popup = w
    }

    private fun tellGoogle(u: String) {
        if (googleTold || u.toUri().host != "accounts.google.com") return
        googleTold = true
        googleLogin = true
    }

    /** 구글 로그인을 그만두고 원래 사이트의 로그인 화면으로 돌아간다 */
    fun leaveGoogle() {
        googleLogin = false
        googleTold = false
        if (popup != null) closePopup() else if (web.canGoBack()) web.goBack()
    }

    fun closePopup() {
        val w = popup ?: return
        popup = null
        w.post { (w.parent as? ViewGroup)?.removeView(w); w.destroy() }
    }

    fun load(u: String) {
        alwaysPC = Naming.host(u).contains("pinterest.")
        useDesktop(desktop)
        web.loadUrl(u)
    }

    /** PC 화면: PC 크롬으로 보이게 하고 폭을 넓게 편다 */
    fun switchDesktop() {
        useDesktop(!desktop)
        // reload()는 앞서 보던 확대 비율을 되살려 PC 화면의 오른쪽이 잘린다
        web.loadUrl(url.ifEmpty { return })
    }

    private fun useDesktop(on: Boolean) {
        desktop = on
        val phone = context.resources.configuration.smallestScreenWidthDp < 600
        // 핀터레스트의 PC용 로그인 창은 휴대폰 폭에서 오른쪽이 잘려 조금 넓게 편다
        val width = if (on) 1280 else if (alwaysPC && phone) 480 else 0
        startScript = Js.start + if (width > 0) Js.wide.replace("1280", "$width") else ""
        web.settings.userAgentString = if (on || alwaysPC) pcAgent else phoneAgent
        scripts.forEach { it.remove() }
        scripts = if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) listOf(WebViewCompat.addDocumentStartJavaScript(web, startScript, setOf("*"))) else emptyList()
    }

    private fun syncPicking() = web.evaluateJavascript("window.__igrabPicking=${picking || holding}", null)

    private suspend fun run(js: String): Any? = suspendCancellableCoroutine { k ->
        web.evaluateJavascript(js) { r -> k.resume(runCatching { JSONTokener(r).nextValue() }.getOrNull()?.takeIf { it != JSONObject.NULL }) }
    }

    /** 어두운 사이트인지. 아직 모르면 null */
    suspend fun looksDark(): Boolean? {
        if (url.isEmpty() || web.width == 0) return null
        val r = run(Js.dark) as? String ?: return null
        if (r.isNotEmpty()) return r == "dark"
        // 화면이 거의 사진 · 영상이면 버튼이 놓인 오른쪽 아래의 실제 밝기를 본다
        val d = (110 * web.resources.displayMetrics.density).roundToInt()
        val shot = snapshot(Rect(web.width - d, web.height - d, web.width, web.height)) ?: return null
        val p = shot.scale(8, 8).scale(1, 1)[0, 0]
        return Color.luminance(p) < .17f
    }

    suspend fun find(px: Float, py: Float, long: Boolean): Picked? {
        val o = run("${Js.pick}(${px / web.width},${py / web.height},$long)") as? JSONObject ?: return null
        val r = Rect((o.getDouble("x") * web.width).roundToInt(), (o.getDouble("y") * web.height).roundToInt(), ((o.getDouble("x") + o.getDouble("w")) * web.width).roundToInt(), ((o.getDouble("y") + o.getDouble("h")) * web.height).roundToInt())
        if (!r.intersect(0, 0, web.width, web.height)) return null
        val n = Regex("""[\d.]+""").findAll(o.getString("back")).map { it.value.toFloat() }.toList()
        val back = if (n.size >= 3) Color.rgb(n[0].roundToInt(), n[1].roundToInt(), n[2].roundToInt()) else Color.WHITE
        return Picked(o.getString("src"), back, r)
    }

    /** 지금 보이는 화면(또는 그 일부)을 찍는다 */
    fun snapshot(rect: Rect = Rect(0, 0, web.width, web.height)): Bitmap? = runCatching {
        val b = createBitmap(rect.width(), rect.height())
        Canvas(b).apply { drawColor(Color.WHITE); translate(-rect.left - web.scrollX.toFloat(), -rect.top - web.scrollY.toFloat()); web.draw(this) }
        b
    }.getOrNull()

    /** 페이지 전체를 한 장으로. 아주 긴 페이지는 조금 줄이고, 그래도 넘치면 위쪽만 담는다 */
    suspend fun fullPage(): Bitmap? {
        // 스크롤해야 불러오는 그림을 미리 불러온다
        run("document.querySelectorAll('img[loading=lazy]').forEach(function(i){i.loading='eager'});1")
        kotlinx.coroutines.delay(1500)
        val ratio = (run("(function(){var d=document.documentElement,b=document.body;return Math.max(d.scrollHeight,b?b.scrollHeight:0)/visualViewport.width})()") as? Number)?.toDouble() ?: return null
        val height = max(web.height, (ratio * web.width).roundToInt())
        val k = min(1f, 8192f / height).coerceAtLeast(.5f)
        return runCatching {
            val b = createBitmap((web.width * k).roundToInt(), min(8192, (height * k).roundToInt()))
            Canvas(b).apply { drawColor(Color.WHITE); scale(k, k); web.draw(this) }
            b
        }.getOrNull()
    }

    fun close() {
        closePopup()
        (web.parent as? ViewGroup)?.removeView(web)
        web.visibility = View.GONE
        web.destroy()
    }
}

/** 사이트 안에서 돌리는 코드 */
private object Js {
    /** 그림을 고르는 동안 사이트의 누르기 동작과, 사이트가 만든 꾹 누르기 메뉴를 막는다. 스크롤 · 확대는 그대로 된다 */
    const val start = """(function(){
      if(window.__igrabReady)return;window.__igrabReady=true;
      window.__igrabPicking=false;
      var timer=0,sx=0,sy=0;
      function stop(){clearTimeout(timer)}
      window.addEventListener('pointerdown',function(e){
        stop();
        if(e.pointerType!=='touch'||!e.isPrimary)return;
        sx=e.clientX;sy=e.clientY;
        var target=e.target,id=e.pointerId;
        timer=setTimeout(function(){target.dispatchEvent(new PointerEvent('pointercancel',{bubbles:true,pointerId:id,pointerType:'touch',isPrimary:true}))},350);
      },{capture:true,passive:true});
      window.addEventListener('pointermove',function(e){if(Math.abs(e.clientX-sx)+Math.abs(e.clientY-sy)>10)stop()},{capture:true,passive:true});
      ['pointerup','pointercancel'].forEach(function(t){window.addEventListener(t,stop,{capture:true,passive:true})});
      window.addEventListener('contextmenu',function(e){e.stopImmediatePropagation()},true);
      ['click','dblclick','mousedown','mouseup','pointerdown','pointerup','touchstart','touchend'].forEach(function(t){
        window.addEventListener(t,function(e){
          if(!window.__igrabPicking)return;
          e.stopImmediatePropagation();
          if(t==='click'||t==='dblclick')e.preventDefault();
        },{capture:true,passive:t.indexOf('touch')===0});
      });
    })();"""

    /** 폭을 1280으로 펼쳐 화면에 맞게 줄여 보여 준다. 사이트가 휴대폰 폭으로 되돌려도 다시 맞춘다 */
    const val wide = """(function(){
      if(window.top!==window)return;
      var want='width=1280,initial-scale='+(screen.width/1280);
      function fix(){
        if(!document.head)return;
        var all=document.querySelectorAll('meta[name="viewport" i]');
        if(!all.length){var m=document.createElement('meta');m.name='viewport';m.content=want;document.head.appendChild(m);return}
        all.forEach(function(m){if(m.content!==want)m.content=want});
      }
      fix();
      new MutationObserver(fix).observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:['content']});
    })();"""

    /** 화면 곳곳의 바탕색을 보고 어두운 사이트인지 센다. 사진 · 영상은 빼고, 화면이 거의 사진뿐이면 빈 문자열 */
    const val dark = """(function(){
      var dark=0,light=0,w=innerWidth,h=innerHeight;
      function lum(c){var m=/rgba?\(([^)]+)\)/.exec(c);if(!m)return null;var v=m[1].split(/[ ,\/]+/).map(Number);
        if(v.length>3&&v[3]<0.5)return null;return (0.299*v[0]+0.587*v[1]+0.114*v[2])/255}
      var base=/^(only )?dark/.test(getComputedStyle(document.documentElement).colorScheme)?0:1;
      for(var i=1;i<=5;i++)for(var j=1;j<=7;j++){
        var list=document.elementsFromPoint(w*i/6,h*j/8),l=null,media=false;
        for(var k=0;k<list.length&&l===null;k++){var e=list[k];
          if(/^(img|video|canvas|iframe|picture)$/i.test(e.tagName)){media=true;break}
          var s=getComputedStyle(e);l=lum(s.backgroundColor);
          if(l===null&&s.backgroundImage.indexOf('url(')>=0&&e!==document.body&&e!==document.documentElement){media=true;break}
        }
        if(media)continue;
        if(l===null)l=base;
        if(l<0.45)dark++;else light++;
      }
      return dark+light<5?'':dark>light?'dark':'light';
    })()"""

    /** 누른 자리(화면 폭 · 높이에 대한 비율)의 그림을 찾는다 */
    const val pick = """(function(x,y,long){
      function bg(el){var b=getComputedStyle(el).backgroundImage;var m=b&&/url\(["']?([^"')]+)["']?\)/.exec(b);return m?m[1]:''}
      function back(el){for(var e=el;e;e=e.parentElement){var c=getComputedStyle(e).backgroundColor;if(c&&c!=='transparent'&&!/^rgba.*, 0\)$/.test(c))return c}return 'rgb(255,255,255)'}
      var vv=window.visualViewport,ox=vv.offsetLeft,oy=vv.offsetTop;x=x*vv.width+ox;y=y*vv.height+oy;
      function out(el,src){var r=el.getBoundingClientRect();return {src:src,back:back(el),x:(r.left-ox)/vv.width,y:(r.top-oy)/vv.height,w:r.width/vv.width,h:r.height/vv.height}}
      var list=document.elementsFromPoint(x,y);
      for(var i=0;i<list.length;i++){var el=list[i];
        if(el.checkVisibility&&!el.checkVisibility({checkOpacity:true}))continue;
        if(el.tagName==='IMG'&&(el.currentSrc||el.src))return out(el,el.currentSrc||el.src);
        if(el.tagName==='VIDEO'||el.tagName==='CANVAS'||el.tagName==='svg')return out(el,'');
        if(long&&(el===document.body||el===document.documentElement))continue;
        var u=bg(el);if(u&&u.indexOf('data:image/svg')!==0)return out(el,new URL(u,document.baseURI).href);
      }
      if(long)return null;
      for(var j=0;j<list.length;j++){var r=list[j].getBoundingClientRect();if(r.width>=40&&r.height>=40&&list[j]!==document.body&&list[j]!==document.documentElement)return out(list[j],'')}
      return null;
    })"""
}
