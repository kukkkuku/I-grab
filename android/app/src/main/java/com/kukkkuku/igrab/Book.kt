package com.kukkkuku.igrab

import android.content.ClipboardManager
import android.content.Context
import android.graphics.Bitmap
import android.graphics.ImageDecoder
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.core.Animatable
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculateCentroid
import androidx.compose.foundation.gestures.calculatePan
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.MenuBook
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material.icons.outlined.AddPhotoAlternate
import androidx.compose.material.icons.outlined.ContentPaste
import androidx.compose.material.icons.outlined.FileDownload
import androidx.compose.material.icons.outlined.GridView
import androidx.compose.material.icons.outlined.Language
import androidx.compose.material.icons.outlined.OpenInFull
import androidx.compose.material.icons.outlined.PhotoLibrary
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChanged
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.zIndex
import coil.compose.AsyncImage
import coil.request.ImageRequest
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlin.math.max
import kotlin.math.roundToInt

/** 스크랩북 한 권: 넘겨보기(책장 넘기기) / 카드 */
@Composable
fun BookScreen(book: Book) {
    val context = LocalContext.current
    val items = Store.lib.of(book.id)
    val (mode, setMode) = rememberPref("book", "flip")
    var sharing by remember { mutableStateOf(false) }
    var menu by remember { mutableStateOf(false) }
    var editing by remember { mutableStateOf(false) }
    var deleting by remember { mutableStateOf(false) }
    var adding by remember { mutableStateOf(false) }

    val header: @Composable () -> Unit = {
        Column(Modifier.padding(bottom = 12.dp), Arrangement.spacedBy(12.dp)) {
            Row(Modifier.height(56.dp), verticalAlignment = Alignment.CenterVertically) {
                IconButton({ App.book = null }) { Icon(Icons.AutoMirrored.Outlined.ArrowBack, "뒤로") }
                Text(book.name, Modifier.weight(1f), fontSize = 19.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Box {
                    IconButton({ sharing = true }, enabled = items.isNotEmpty()) { Icon(Icons.Outlined.Share, "스크랩북 전체 공유 · 다운로드") }
                    DropdownMenu(sharing, { sharing = false }) {
                        Item("전체 공유 (${items.size}장)", Icons.Outlined.Share) { sharing = false; Export.share(context, items, book.name) }
                        Item("전체 갤러리에 다운로드", Icons.Outlined.FileDownload) { sharing = false; Export.save(context, items, book.name) }
                    }
                }
                Box {
                    IconButton({ menu = true }) { Icon(Icons.Filled.MoreHoriz, "스크랩북 더 보기") }
                    BookMenu(book, menu, { menu = false }, { editing = true }, { deleting = true })
                }
            }
            Switcher(mode, listOf(Triple("flip", "넘겨보기", Icons.AutoMirrored.Outlined.MenuBook), Triple("cards", "카드", Icons.Outlined.GridView)), Modifier.fillMaxWidth(), onChange = setMode)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button({ App.target = book.id; App.tab = 1 }, Modifier.weight(1f).height(46.dp), shape = RoundedCornerShape(12.dp), colors = ButtonDefaults.buttonColors(containerColor = Tone.ink), contentPadding = androidx.compose.foundation.layout.PaddingValues(8.dp)) {
                    Icon(Icons.Outlined.Language, null, Modifier.size(18.dp)); Text("사이트에서 담기", Modifier.padding(start = 6.dp), maxLines = 1)
                }
                OutlinedButton({ adding = true }, Modifier.weight(1f).height(46.dp), shape = RoundedCornerShape(12.dp), colors = ButtonDefaults.outlinedButtonColors(contentColor = Tone.ink), contentPadding = androidx.compose.foundation.layout.PaddingValues(8.dp)) {
                    Icon(Icons.Outlined.AddPhotoAlternate, null, Modifier.size(18.dp)); Text("사진 · 붙여넣기", Modifier.padding(start = 6.dp), maxLines = 1)
                }
            }
        }
    }
    if (mode == "cards" && items.isNotEmpty()) CaptureGrid(items, header)
    else Column(Modifier.fillMaxSize().padding(start = 16.dp, end = 16.dp, bottom = 16.dp)) {
        header()
        if (items.isEmpty()) Column(Modifier.fillMaxWidth().padding(top = 24.dp), Arrangement.spacedBy(14.dp), Alignment.CenterHorizontally) {
            BookCover(book, Modifier.width(110.dp))
            Text("아직 빈 스크랩북이에요. 위 버튼으로 캡쳐를 담아 보세요.", color = Tone.dim, fontSize = 14.sp)
        } else key(items.map { it.id }) { Flip(book, items, Modifier.weight(1f).widthIn(max = 760.dp).align(Alignment.CenterHorizontally)) }
    }
    if (editing) EditBookDialog(book) { editing = false }
    if (deleting) DeleteBookDialog(book) { deleting = false }
    if (adding) AddPhotosSheet(book) { adding = false }
}

/** 넘기는 쪽은 왼쪽 책등을 축으로 돌아가고, 다음 쪽은 그 아래에 가만히 있다 */
@Composable
private fun Flip(book: Book, items: List<Capture>, modifier: Modifier) {
    val pager = rememberPagerState { items.size + 1 }
    var zoomed by remember { mutableStateOf(false) }
    HorizontalPager(pager, modifier.fillMaxSize().clip(RoundedCornerShape(20.dp)).background(Color(0xFF2B2926)), beyondViewportPageCount = 1, userScrollEnabled = !zoomed, key = { if (it == 0) "cover" else items[it - 1].id }) { i ->
        Box(
            Modifier.fillMaxSize().zIndex(-i.toFloat()).graphicsLayer {
                val off = (pager.currentPage - i) + pager.currentPageOffsetFraction
                translationX = off * size.width
                if (off > 0f) {
                    transformOrigin = TransformOrigin(0f, .5f)
                    cameraDistance = 24f
                    rotationY = -90f * off.coerceAtMost(1f)
                    if (off >= .99f) alpha = 0f
                }
            },
        ) {
            if (i == 0) CoverPage(book, items)
            else BookPage(items[i - 1], i, items.size, book.name, onZoom = { if (pager.settledPage == i) zoomed = it }) { App.viewing = Viewing(items.map { it.id }, i - 1) }
            // 넘어가는 동안 살짝 그늘이 진다
            Box(Modifier.fillMaxSize().graphicsLayer {
                val off = (pager.currentPage - i) + pager.currentPageOffsetFraction
                alpha = if (off > 0f) (off * .45f).coerceAtMost(.45f) else if (off > -1f) -off * .15f else 0f
            }.background(Color.Black))
        }
    }
}

@Composable
private fun CoverPage(book: Book, items: List<Capture>) {
    Column(Modifier.fillMaxSize().background(Tone.ink).padding(24.dp)) {
        Column(Modifier.weight(1f, fill = false).aspectRatio(.76f), Arrangement.spacedBy(8.dp)) {
            items.take(4).chunked(2).forEach { row ->
                Row(Modifier.weight(1f, fill = false), Arrangement.spacedBy(8.dp)) {
                    row.forEach { AsyncImage(it.thumb, null, Modifier.weight(1f).aspectRatio(3f / 4f).clip(RoundedCornerShape(6.dp)), contentScale = ContentScale.Crop, alignment = Alignment.TopCenter) }
                    if (row.size == 1) Box(Modifier.weight(1f))
                }
            }
        }
        Text("I-grab 레퍼런스", Modifier.padding(top = 20.dp), color = Color(0xFFF39A4A), fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
        Text(book.name, color = Color.White, fontSize = 32.sp, lineHeight = 38.sp, fontWeight = FontWeight.Bold, maxLines = 3, overflow = TextOverflow.Ellipsis)
        Text("${items.size}장", color = Color.White.copy(alpha = .6f), fontSize = 14.sp)
    }
}

@Composable
private fun BookPage(c: Capture, number: Int, total: Int, name: String, onZoom: (Boolean) -> Unit, onOpen: () -> Unit) {
    val context = LocalContext.current
    Column(Modifier.fillMaxSize().background(Tone.page).padding(16.dp)) {
        Box(Modifier.weight(1f).fillMaxWidth()) {
            ZoomImage(c, Modifier.fillMaxSize(), onZoom)
            IconButton(onOpen, Modifier.align(Alignment.TopEnd).padding(6.dp).size(42.dp).background(Color.Black.copy(alpha = .55f), CircleShape)) {
                Icon(Icons.Outlined.OpenInFull, "화면 가득 크게 보기", Modifier.size(18.dp), tint = Color.White)
            }
        }
        Row(Modifier.padding(top = 8.dp), verticalAlignment = Alignment.Bottom) {
            Column(Modifier.weight(1f)) {
                Text(c.site ?: "사이트 없음", fontSize = 15.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (c.memo.isNotEmpty()) Text(c.memo, color = Tone.dim, fontSize = 13.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                if (c.tags.isNotEmpty()) Text(c.tags.joinToString(" ") { "#$it" }, color = Tone.clay, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                c.page?.let { Text(it.removePrefix("https://"), color = Tone.dim, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis) }
            }
            Column(horizontalAlignment = Alignment.End) {
                Row {
                    IconButton({ Export.share(context, listOf(c), name) }) { Icon(Icons.Outlined.Share, "이 그림 공유") }
                    IconButton({ Export.save(context, listOf(c), name) }) { Icon(Icons.Outlined.FileDownload, "이 그림 다운로드") }
                }
                Text("$number / $total", color = Tone.dim, fontSize = 13.sp)
            }
        }
    }
}

/** 두 손가락 또는 두 번 누르기로 확대하는 그림. 확대하지 않았을 때의 한 손가락 끌기는 쪽 넘기기에 남겨 둔다 */
@Composable
fun ZoomImage(c: Capture, modifier: Modifier = Modifier, onZoom: (Boolean) -> Unit = {}) {
    var scale by remember(c.id) { mutableFloatStateOf(1f) }
    var move by remember(c.id) { mutableStateOf(Offset.Zero) }
    val anim = remember(c.id) { Animatable(0f) }
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    // 세로로 아주 긴 그림도 가로로 꽉 차게 키울 수 있어야 글자를 읽는다
    val maxScale = max(5f, c.height.toFloat() / c.width * 1.5f)

    fun settle(s: Float, m: Offset, w: Int, h: Int) {
        scale = s.coerceIn(1f, maxScale)
        val fit = minOf(w.toFloat() / c.width, h.toFloat() / c.height)
        val mx = max(0f, (c.width * fit * scale - w) / 2)
        val my = max(0f, (c.height * fit * scale - h) / 2)
        move = Offset(m.x.coerceIn(-mx, mx), m.y.coerceIn(-my, my))
        onZoom(scale > 1.01f)
    }
    AsyncImage(
        ImageRequest.Builder(context).data(c.file).size(4096).placeholderMemoryCacheKey(c.thumb.path).build(), "캡쳐 그림",
        modifier.clipToBounds().pointerInput(c.id) {
            awaitEachGesture {
                awaitFirstDown(requireUnconsumed = false)
                do {
                    val e = awaitPointerEvent()
                    val fingers = e.changes.count { it.pressed }
                    if (fingers > 1 || (scale > 1.01f && fingers == 1)) {
                        val z = e.calculateZoom()
                        val at = e.calculateCentroid(useCurrent = false).let { if (it == Offset.Unspecified) Offset(size.width / 2f, size.height / 2f) else it }
                        val from = at - Offset(size.width / 2f, size.height / 2f)
                        val k = (scale * z).coerceIn(1f, maxScale) / scale
                        settle(scale * k, from - (from - move) * k + e.calculatePan(), size.width, size.height)
                        e.changes.forEach { if (it.positionChanged()) it.consume() }
                    }
                } while (e.changes.any { it.pressed })
            }
        }.pointerInput(c.id) {
            detectTapGestures(onDoubleTap = { p ->
                val from = p - Offset(size.width / 2f, size.height / 2f)
                val s0 = scale
                val m0 = move
                val fit = minOf(size.width.toFloat() / c.width, size.height.toFloat() / c.height)
                val s1 = if (s0 > 1.01f) 1f else max(2.5f, size.width / (c.width * fit))
                val m1 = if (s1 == 1f) Offset.Zero else from - (from - m0) * (s1 / s0)
                scope.launch {
                    anim.snapTo(0f)
                    anim.animateTo(1f) { settle(s0 + (s1 - s0) * value, m0 + (m1 - m0) * value, size.width, size.height) }
                }
            })
        }.graphicsLayer { scaleX = scale; scaleY = scale; translationX = move.x; translationY = move.y },
        contentScale = ContentScale.Fit,
    )
}

/** 사진 · 붙여넣기로 넣기 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AddPhotosSheet(book: Book?, onClose: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val images = remember { mutableStateListOf<Capture>() }
    var message by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    suspend fun load(uris: List<Uri>) {
        busy = true
        var failed = 0
        for (u in uris) withContext(Dispatchers.IO) { runCatching { decode(context, u) }.getOrNull() }?.let { Store.prepare(it) }?.let { images += it } ?: failed++
        message = if (failed > 0) "${failed}장은 읽지 못했어요." else ""
        busy = false
    }
    val pick = rememberLauncherForActivityResult(ActivityResultContracts.PickMultipleVisualMedia(30)) { uris -> scope.launch { load(uris) } }
    ModalBottomSheet({ Store.discard(images.toList()); onClose() }, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = Tone.paper) {
        Column(Modifier.fillMaxWidth().navigationBarsPadding().padding(start = 20.dp, end = 20.dp, bottom = 20.dp), Arrangement.spacedBy(14.dp)) {
            Text(if (book == null) "캡쳐 넣기" else "「${book.name}」에 넣기", fontSize = 20.sp, fontWeight = FontWeight.Bold)
            if (images.isEmpty()) Text("폰에서 캡쳐한 화면이나 복사한 그림을 넣어요.", color = Tone.dim)
            else Row(Modifier.horizontalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
                images.forEach { AsyncImage(it.thumb, null, Modifier.size(100.dp, 140.dp).clip(RoundedCornerShape(10.dp)), contentScale = ContentScale.Crop) }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton({
                    val clip = context.getSystemService(ClipboardManager::class.java).primaryClip
                    val uris = clip?.let { c -> (0 until c.itemCount).mapNotNull { c.getItemAt(it).uri } }.orEmpty()
                    if (uris.isEmpty()) message = "복사한 그림이 없어요." else scope.launch { load(uris) }
                }, Modifier.weight(1f).height(48.dp)) { Icon(Icons.Outlined.ContentPaste, null, Modifier.size(18.dp)); Text("붙여넣기", Modifier.padding(start = 6.dp)) }
                OutlinedButton({ pick.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }, Modifier.weight(1f).height(48.dp)) {
                    Icon(Icons.Outlined.PhotoLibrary, null, Modifier.size(18.dp)); Text("사진 고르기", Modifier.padding(start = 6.dp))
                }
            }
            if (message.isNotEmpty()) Text(message, color = Color(0xFFC62828), fontSize = 13.sp)
            Button({
                Store.add(images.toList(), null, book ?: Book(name = Naming.unique(Naming.dateBook(), Store.lib.books.map { it.name })))
                App.show("${images.size}장을 넣었어요")
                onClose()
            }, Modifier.fillMaxWidth().height(50.dp), enabled = images.isNotEmpty() && !busy, shape = RoundedCornerShape(12.dp)) { Text(if (busy) "잠시만요…" else "${images.size}장 저장") }
        }
    }
}

private fun decode(context: Context, uri: Uri): Bitmap = ImageDecoder.decodeBitmap(ImageDecoder.createSource(context.contentResolver, uri)) { d, info, _ ->
    d.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
    val long = max(info.size.width, info.size.height)
    val limit = if (info.size.height > info.size.width * 3) 8192 else 3600
    if (long > limit) d.setTargetSize((info.size.width.toFloat() * limit / long).roundToInt().coerceAtLeast(1), (info.size.height.toFloat() * limit / long).roundToInt().coerceAtLeast(1))
}
