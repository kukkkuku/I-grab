package com.kukkkuku.igrab

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Rect
import android.util.Base64
import android.webkit.CookieManager
import android.view.ViewGroup
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.CropFree
import androidx.compose.material.icons.outlined.DesktopWindows
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.Image
import androidx.compose.material.icons.outlined.KeyboardArrowDown
import androidx.compose.material.icons.outlined.Menu
import androidx.compose.material.icons.outlined.OpenInBrowser
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Screenshot
import androidx.compose.material.icons.outlined.Smartphone
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import coil.compose.AsyncImage
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.core.graphics.drawable.toBitmap
import coil.imageLoader
import coil.request.ImageRequest
import coil.size.Precision
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.net.HttpURLConnection
import java.net.URL
import java.nio.ByteBuffer
import kotlin.math.abs
import kotlin.math.min
import kotlin.math.roundToInt

private enum class Mode { None, Pick, Region }

/** 앱 안 브라우저: 사이트를 보고, 그림 고르기 · 영역 드래그 · 보이는 화면 · 페이지 전체로 담는다 */
@Composable
fun BrowserScreen(site: Site) = DarkTheme {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val haptic = LocalHapticFeedback.current
    val store = remember { WebStore(context) }
    val tray = remember { mutableStateListOf<Capture>() }
    /** 받고 있는 그림(주소). 받는 동안에도 화면은 멈추지 않는다 */
    val receiving = remember { mutableStateListOf<String>() }
    var mode by remember { mutableStateOf(Mode.None) }
    var toolsOpen by remember { mutableStateOf(false) }
    var darkSite by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf("") }
    var note by remember { mutableStateOf("") }
    var outline by remember { mutableStateOf<Rect?>(null) }
    var saving by remember { mutableStateOf(false) }
    var leaving by remember { mutableStateOf(false) }
    val (knows, setKnows) = rememberPref("knowsLongPress", "")
    var tip by remember { mutableStateOf(knows.isEmpty()) }

    val flash = { t: String -> note = t }
    val leave = { if (tray.isEmpty() && receiving.isEmpty()) App.browsing = null else leaving = true }
    val discardAll = { Store.discard(tray.toList()); App.browsing = null }
    /** 그림을 파일로 적어 바구니에 담는다(여러 장을 담아도 메모리가 차지 않게) */
    fun add(id: String = newId(), page: String = store.url.ifEmpty { site.url }, imageUrl: String? = null, get: suspend () -> Bitmap?) {
        receiving += id
        scope.launch {
            val c = get()?.let { Store.prepare(it, page, imageUrl) }
            receiving -= id
            if (c == null) flash("담지 못했어요. 「영역 드래그」로 담아 보세요.")
            else { tray += c; flash("${tray.size}장 담았어요. 위쪽 하트를 누르면 저장해요") }
        }
    }
    fun pick(x: Float, y: Float, long: Boolean) {
        if (busy.isNotEmpty()) return
        val page = store.url
        scope.launch {
            val p = store.find(x, y, long)
            if (p == null) {
                // 꾹 누르기는 그림이 아니면 조용히 넘어간다
                if (!long) flash("그 자리에서 그림을 못 찾았어요. 그림 위를 눌러 주세요.")
                return@launch
            }
            if (p.src.isNotEmpty() && (p.src in receiving || tray.any { it.imageUrl == p.src })) { flash("이미 담은 그림이에요"); return@launch }
            haptic.performHapticFeedback(HapticFeedbackType.LongPress)
            if (long) { setKnows("1"); tip = false }
            outline = p.rect
            // 그림 파일을 못 받을 때 쓸 화면을 지금 찍어 둔다(받는 사이에 스크롤할 수 있으므로)
            val shot = store.snapshot(p.rect)
            val agent = store.web.settings.userAgentString
            add(p.src.ifEmpty { newId() }, page, p.src.takeIf { it.startsWith("http") }) { (if (p.src.isEmpty()) null else fetchPicture(context, p, page, agent)) ?: shot }
        }
    }

    DisposableEffect(Unit) {
        store.onPick = { x, y -> pick(x, y, false) }
        store.onLongPress = { x, y -> if (mode == Mode.None) pick(x, y, true) }
        store.load(site.url)
        onDispose { store.close() }
    }
    LaunchedEffect(mode) { store.picking = mode == Mode.Pick }
    LaunchedEffect(note) { if (note.isNotEmpty()) { delay(2400); note = "" } }
    LaunchedEffect(outline) { if (outline != null) { delay(600); outline = null } }
    LaunchedEffect(store.loading) { if (!store.loading && store.url.isNotEmpty()) { delay(6000); tip = false } }
    LaunchedEffect(Unit) { while (true) { store.looksDark()?.let { darkSite = it }; delay(1500) } }
    BackHandler {
        when {
            mode != Mode.None -> mode = Mode.None
            toolsOpen -> toolsOpen = false
            store.web.canGoBack() -> store.web.goBack()
            else -> leave()
        }
    }

    Column(Modifier.fillMaxSize().background(Tone.night).pointerInput(Unit) {}.statusBarsPadding().navigationBarsPadding().imePadding()) {
        // 위 막대: 메뉴 · 사이트 이름 · 담은 수(저장)
        Row(Modifier.fillMaxWidth().height(52.dp).padding(horizontal = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            SiteMenu(site, store, onAdd = { addSite(site); flash("사이트 목록에 추가했어요") }, onClose = { leave() })
            Row(Modifier.weight(1f), Arrangement.Center, Alignment.CenterVertically) {
                Text(site.name, color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (store.loading) CircularProgressIndicator(Modifier.padding(start = 8.dp).size(16.dp), color = Tone.nightIcon, strokeWidth = 2.dp)
            }
            Box {
                IconButton({
                    if (tray.isNotEmpty() && receiving.isEmpty()) saving = true
                    else if (receiving.isEmpty()) flash("아직 담은 그림이 없어요. 그림을 꾹 누르면 담겨요")
                }) { Icon(if (tray.isEmpty()) Icons.Outlined.FavoriteBorder else Icons.Filled.Favorite, "담은 그림 ${tray.size}장 저장", tint = if (tray.isEmpty()) Color.White else Color(0xFFE2663D)) }
                if (receiving.isNotEmpty()) CircularProgressIndicator(Modifier.align(Alignment.TopEnd).padding(4.dp).size(14.dp), color = Color.White, strokeWidth = 2.dp)
                else if (tray.isNotEmpty()) Text("${tray.size}", Modifier.align(Alignment.TopEnd).background(Color.White, CircleShape).padding(horizontal = 6.dp), color = Tone.night, fontSize = 12.sp, lineHeight = 17.sp, fontWeight = FontWeight.Bold)
            }
        }
        Row(Modifier.fillMaxWidth().padding(start = 18.dp, end = 8.dp, bottom = 12.dp), verticalAlignment = Alignment.CenterVertically) {
            TargetPicker(site, Modifier.weight(1f))
            // 아이콘은 지금 보는 화면이고 누르면 바뀐다
            IconButton({ store.switchDesktop(); flash(if (store.desktop) "PC 화면으로 봐요" else "휴대폰 화면으로 봐요") }, Modifier.padding(start = 6.dp)) {
                Icon(if (store.desktop) Icons.Outlined.DesktopWindows else Icons.Outlined.Smartphone, if (store.desktop) "휴대폰 화면으로 보기" else "PC 화면으로 보기", Modifier.size(28.dp), tint = Tone.nightIcon)
            }
        }
        Box(Modifier.weight(1f).fillMaxWidth().background(Color.White)) {
            AndroidView({ store.host }, Modifier.fillMaxSize())
            outline?.let { r ->
                val d = LocalDensity.current
                Box(Modifier.offset { IntOffset(r.left, r.top) }.size(with(d) { r.width().toDp() }, with(d) { r.height().toDp() }).background(Tone.clay.copy(alpha = .18f)).border(4.dp, Tone.clay, RoundedCornerShape(4.dp)))
            }
            if (mode == Mode.Pick) Hint("담을 그림을 누르세요 · 스크롤도 돼요", Modifier.align(Alignment.TopCenter))
            if (mode == Mode.None && tip && !store.loading) Hint("그림을 꾹 누르면 바로 담겨요", Modifier.align(Alignment.TopCenter))
            if (mode == Mode.Region) RegionLayer { r ->
                mode = Mode.None
                if (r != null) { val shot = store.snapshot(r); add { shot } }
            }
            // 바깥을 누르면 접힌다
            if (toolsOpen) Box(Modifier.fillMaxSize().pointerInput(Unit) { awaitPointerEventScope { while (true) { awaitPointerEvent().changes.forEach { it.consume() }; toolsOpen = false } } })
            if (note.isNotEmpty()) Text(note, Modifier.align(Alignment.BottomStart).padding(start = 16.dp, end = 88.dp, bottom = 24.dp).background(Tone.ink, RoundedCornerShape(10.dp)).border(1.dp, Color.White.copy(alpha = .35f), RoundedCornerShape(10.dp)).padding(10.dp), color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
            Tools(
                mode != Mode.None, toolsOpen, darkSite, Modifier.align(Alignment.BottomEnd),
                onButton = { if (mode != Mode.None) mode = Mode.None else toolsOpen = !toolsOpen },
            ) { which ->
                toolsOpen = false
                when (which) {
                    0 -> mode = Mode.Pick
                    1 -> mode = Mode.Region
                    2 -> { val shot = store.snapshot(); add { shot } }
                    else -> scope.launch {
                        busy = "페이지 전체를 찍는 중…"
                        val b = store.fullPage()
                        busy = ""
                        if (b != null) add { b } else flash("페이지 전체를 찍지 못했어요. 「보이는 화면」으로 해 보세요.")
                    }
                }
            }
            if (busy.isNotEmpty()) Box(Modifier.fillMaxSize().background(Color.White.copy(alpha = .5f)).pointerInput(Unit) {}, Alignment.Center) {
                Text(busy, Modifier.background(Tone.ink, CircleShape).padding(horizontal = 16.dp, vertical = 10.dp), color = Color.White, fontWeight = FontWeight.SemiBold)
            }
        }
    }

    store.popup?.let { w ->
        Dialog({ store.closePopup() }, DialogProperties(usePlatformDefaultWidth = false, dismissOnClickOutside = false, decorFitsSystemWindows = false)) {
            Column(Modifier.fillMaxSize().background(Tone.night).systemBarsPadding().imePadding()) {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    TextButton({ store.closePopup() }) { Text("닫기") }
                    // 어느 사이트의 로그인 화면인지 확인하고 입력할 수 있게 주소를 보여 준다
                    Text(store.popupHost, Modifier.weight(1f).padding(end = 16.dp), color = Tone.nightIcon, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                AndroidView({ (w.parent as? ViewGroup)?.removeView(w); w }, Modifier.weight(1f).fillMaxWidth())
            }
        }
    }
    if (store.googleLogin) AlertDialog(
        onDismissRequest = { store.googleLogin = false },
        title = { Text("구글 계정으로는 로그인이 안 돼요", fontSize = 19.sp, fontWeight = FontWeight.Bold) },
        text = { Text("구글이 앱 안에서 하는 로그인을 막고 있어요. 이메일과 비밀번호로 로그인해 주세요.\n\n구글로 가입해서 비밀번호가 없다면, 사이트의 「비밀번호 찾기」에서 구글 메일 주소를 넣고 새로 만들면 돼요.") },
        confirmButton = { TextButton({ store.leaveGoogle() }) { Text("이메일로 로그인") } },
        dismissButton = { TextButton({ store.googleLogin = false }) { Text("그래도 해 보기") } },
    )
    if (leaving) AlertDialog(
        onDismissRequest = { leaving = false },
        title = { Text("담은 ${tray.size + receiving.size}장을 아직 저장하지 않았어요", fontSize = 19.sp, fontWeight = FontWeight.Bold) },
        confirmButton = {
            Column(horizontalAlignment = Alignment.End) {
                TextButton({ leaving = false; saving = true }) { Text("저장하기") }
                TextButton({ leaving = false; discardAll() }) { Text("버리고 나가기", color = Color(0xFFFF8A80)) }
                TextButton({ leaving = false }) { Text("계속 담기") }
            }
        },
    )
    if (saving) SaveSheet(tray, receiving.size, site, { saving = false }) { name ->
        App.target = null
        App.browsing = null
        App.show(if (name != null) "「$name」에 담았어요" else "담았어요")
    }
}

@Composable
private fun SiteMenu(site: Site, store: WebStore, onAdd: () -> Unit, onClose: () -> Unit) {
    val context = LocalContext.current
    var open by remember { mutableStateOf(false) }
    Box {
        IconButton({ open = true }) { Icon(Icons.Outlined.Menu, "메뉴", tint = Color.White) }
        DropdownMenu(open, { open = false }) {
            Text(Naming.host(store.url).ifEmpty { site.name }, Modifier.padding(horizontal = 14.dp, vertical = 6.dp), color = Tone.nightIcon, fontSize = 13.sp)
            Item("뒤로", Icons.AutoMirrored.Outlined.ArrowBack, store.canGoBack) { open = false; store.web.goBack() }
            Item("새로고침", Icons.Outlined.Refresh) { open = false; store.web.reload() }
            Item("브라우저로 열기", Icons.Outlined.OpenInBrowser) { open = false; openOutside(context, store.url.ifEmpty { site.url }) }
            // 링크로 연 새 사이트
            if (Store.lib.sites.none { !it.hidden && Naming.siteHost(it.url) == Naming.siteHost(site.url) }) Item("사이트 목록에 추가", Icons.Outlined.Add) { open = false; onAdd() }
            Item("사이트 닫기", Icons.Outlined.Close) { open = false; onClose() }
        }
    }
}

@Composable
private fun TargetPicker(site: Site, modifier: Modifier) {
    var open by remember { mutableStateOf(false) }
    val books = Store.lib.books
    val name = books.find { it.id == App.target }?.name ?: "새 스크랩북"
    Box(modifier) {
        Row(
            Modifier.fillMaxWidth().height(48.dp).clip(RoundedCornerShape(10.dp)).background(Tone.nightField).border(1.dp, Tone.nightLine, RoundedCornerShape(10.dp)).clickable { open = true }.padding(horizontal = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(name, Modifier.weight(1f), color = Color.White, fontSize = 15.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Icon(Icons.Outlined.KeyboardArrowDown, "담을 스크랩북 고르기", tint = Color.White)
        }
        DropdownMenu(open, { open = false }) {
            Item("새 스크랩북 (${site.name})") { open = false; App.target = null }
            books.forEach { b -> Item(b.name) { open = false; App.target = b.id } }
        }
    }
}

@Composable
private fun Hint(text: String, modifier: Modifier) = Text(text, modifier.padding(top = 8.dp).background(Tone.clay, CircleShape).padding(horizontal = 12.dp, vertical = 6.dp), color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.Bold)

/** 플로팅 버튼. 어두운 사이트면 밝게, 밝은 사이트면 어둡게 */
@Composable
private fun Tools(active: Boolean, open: Boolean, darkSite: Boolean, modifier: Modifier, onButton: () -> Unit, onTool: (Int) -> Unit) {
    val fill by animateColorAsState(if (darkSite) Color.White else Tone.nightField, label = "fill")
    val ink = if (darkSite) Tone.night else Color.White
    val turn by animateFloatAsState(if (open || active) 45f else 0f, label = "turn")
    Column(modifier.padding(16.dp), Arrangement.spacedBy(10.dp), Alignment.End) {
        val tools = listOf<Pair<String, ImageVector>>("그림 고르기" to Icons.Outlined.Image, "영역 드래그" to Icons.Outlined.CropFree, "보이는 화면" to Icons.Outlined.Screenshot, "페이지 전체" to Icons.Outlined.Description)
        AnimatedVisibility(open) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp), horizontalAlignment = Alignment.End) {
                tools.forEachIndexed { i, (label, icon) ->
                    Row(
                        Modifier.shadow(5.dp, CircleShape).clip(CircleShape).background(fill).border(1.dp, ink.copy(alpha = .35f), CircleShape).clickable { onTool(i) }.height(46.dp).padding(horizontal = 16.dp),
                        Arrangement.spacedBy(8.dp), Alignment.CenterVertically,
                    ) {
                        Icon(icon, null, Modifier.size(20.dp), tint = ink)
                        Text(label, color = ink, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        }
        Box(
            Modifier.size(56.dp).shadow(7.dp, CircleShape).clip(CircleShape).background(if (active) Tone.clay else fill).border(1.dp, ink.copy(alpha = .35f), CircleShape).clickable(onClick = onButton),
            Alignment.Center,
        ) { Icon(Icons.Outlined.Add, if (active) "담기 끝내기" else if (open) "담기 도구 접기" else "담기 도구", Modifier.size(28.dp).rotate(turn), tint = if (active) Color.White else ink) }
    }
}

/** 손가락으로 끌어 사각형을 그린다. 너무 작으면 null */
@Composable
private fun RegionLayer(onDone: (Rect?) -> Unit) {
    var from by remember { mutableStateOf<Offset?>(null) }
    var to by remember { mutableStateOf(Offset.Zero) }
    val d = LocalDensity.current
    Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = .22f)).pointerInput(Unit) {
        detectDragGestures(
            onDragStart = { from = it; to = it },
            onDragCancel = { from = null },
            onDragEnd = {
                val a = from
                from = null
                if (a == null) onDone(null) else {
                    val r = Rect(min(a.x, to.x).roundToInt(), min(a.y, to.y).roundToInt(), maxOf(a.x, to.x).roundToInt(), maxOf(a.y, to.y).roundToInt())
                    onDone(if (r.intersect(0, 0, size.width, size.height) && r.width() > 30 && r.height() > 30) r else null)
                }
            },
        ) { change, _ -> change.consume(); to = change.position }
    }) {
        val a = from
        if (a == null) Hint("담을 곳을 손가락으로 끌어 사각형을 그리세요", Modifier.align(Alignment.TopCenter))
        else Box(Modifier.offset { IntOffset(min(a.x, to.x).roundToInt(), min(a.y, to.y).roundToInt()) }.size(with(d) { abs(a.x - to.x).toDp() }, with(d) { abs(a.y - to.y).toDp() }).background(Color.White.copy(alpha = .12f)).border(2.dp, Color.White))
    }
}

/** 담은 캡쳐 저장: 스크랩북을 고르지 않으면 사이트 이름으로 새 스크랩북을 만든다 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun SaveSheet(shots: MutableList<Capture>, receiving: Int, site: Site, onClose: () -> Unit, onDone: (String?) -> Unit) {
    val books = Store.lib.books
    /** "" = 새 스크랩북, "none" = 넣지 않음 */
    var where by remember { mutableStateOf(books.find { it.id == App.target }?.id ?: "") }
    var tags by remember { mutableStateOf("") }
    var memo by remember { mutableStateOf("") }
    ModalBottomSheet(onClose, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = Tone.night) {
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).navigationBarsPadding().padding(start = 20.dp, end = 20.dp, bottom = 20.dp), Arrangement.spacedBy(14.dp)) {
            Text("캡쳐 저장", color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.Bold)
            Row(Modifier.horizontalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
                shots.toList().forEach { s ->
                    Box {
                        AsyncImage(s.thumb, null, Modifier.size(96.dp, 128.dp).clip(RoundedCornerShape(10.dp)), contentScale = ContentScale.Crop)
                        // 여기서 뺀 그림은 「계속 담기」로 돌아가도 빠져 있다
                        Box(Modifier.align(Alignment.TopEnd).size(40.dp).clickable { shots.remove(s); Store.discard(listOf(s)); if (shots.isEmpty()) onClose() }, Alignment.Center) {
                            Icon(Icons.Outlined.Close, "이 그림 빼기", Modifier.size(24.dp).background(Color.Black.copy(alpha = .6f), CircleShape).padding(4.dp), tint = Color.White)
                        }
                    }
                }
            }
            Text("어느 스크랩북에 담을까요?", color = Tone.nightIcon, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
            Chooser(where, listOf("" to "+ 새 스크랩북 만들기 (${site.name})", "none" to "스크랩북에 넣지 않음") + books.map { it.id to it.name }) { where = it }
            OutlinedTextField(tags, { tags = it }, Modifier.fillMaxWidth(), label = { Text("태그 (띄어쓰기로 나눔)") }, singleLine = true)
            OutlinedTextField(memo, { memo = it }, Modifier.fillMaxWidth(), label = { Text("메모") }, maxLines = 5)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                TextButton(onClose) { Text("계속 담기") }
                Button({
                    val book = when (where) {
                        "" -> Book(name = Naming.unique(site.name, books.map { it.name }))
                        "none" -> null
                        else -> books.find { it.id == where }
                    }
                    Store.add(shots.toList(), site, book, memo.trim(), Naming.tags(tags))
                    onDone(book?.name)
                }, Modifier.weight(1f).height(50.dp), enabled = shots.isNotEmpty() && receiving == 0, shape = RoundedCornerShape(12.dp)) { Text("${shots.size}장 저장", fontWeight = FontWeight.Bold) }
            }
        }
    }
}

/** 그림 원본을 받는다. 못 받거나 그림이 아니면 null */
private suspend fun fetchPicture(context: Context, p: Picked, page: String, agent: String): Bitmap? = withContext(Dispatchers.IO) {
    runCatching {
        val bytes = if (p.src.startsWith("data:")) {
            val body = p.src.substringAfter(',')
            if (p.src.substringBefore(',').endsWith("base64")) Base64.decode(body, Base64.DEFAULT) else android.net.Uri.decode(body).toByteArray()
        } else if (p.src.startsWith("http")) {
            val c = URL(p.src).openConnection() as HttpURLConnection
            c.connectTimeout = 15_000
            c.readTimeout = 20_000
            c.setRequestProperty("Referer", page)
            c.setRequestProperty("User-Agent", agent)
            CookieManager.getInstance().getCookie(p.src)?.let { c.setRequestProperty("Cookie", it) }
            try { check(c.responseCode == 200); c.inputStream.use { it.readBytes() } } finally { c.disconnect() }
        } else return@withContext null
        // 벡터 그림은 정해진 크기가 없어 보기 좋은 크기로 그린다
        val svg = String(bytes, 0, min(bytes.size, 600)).contains("<svg")
        val r = ImageRequest.Builder(context).data(ByteBuffer.wrap(bytes)).allowHardware(false).size(if (svg) 1440 else 3600)
            .precision(if (svg) Precision.EXACT else Precision.INEXACT).memoryCachePolicy(coil.request.CachePolicy.DISABLED).build()
        context.imageLoader.execute(r).drawable?.let { d ->
            val b = d.toBitmap()
            Pictures.flat(if (b.config == Bitmap.Config.HARDWARE) b.copy(Bitmap.Config.ARGB_8888, false) else b, p.back)
        }
    }.getOrNull()
}
