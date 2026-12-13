package com.kukkkuku.igrab

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.FileDownload
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** 캡쳐 크게 보기: 좌우로 넘기기, 페이지 열기 · 공유 · 다운로드 · 고치기 · 지우기 */
@Composable
fun ViewerScreen(v: Viewing) {
    val context = LocalContext.current
    val lib = Store.lib
    val items = v.ids.mapNotNull { id -> lib.captures.find { it.id == id } }
    LaunchedEffect(items.isEmpty()) { if (items.isEmpty()) App.viewing = null }
    if (items.isEmpty()) return
    val pager = rememberPagerState(v.index.coerceIn(items.indices)) { items.size }
    var zoomed by remember { mutableStateOf(false) }
    var editing by remember { mutableStateOf<Capture?>(null) }
    var deleting by remember { mutableStateOf<Capture?>(null) }
    val close = { App.viewing = null }
    BackHandler(onBack = close)
    LaunchedEffect(pager.settledPage) { zoomed = false }

    Column(Modifier.fillMaxSize().background(Color.Black).pointerInput(Unit) {}.statusBarsPadding().navigationBarsPadding()) {
        val c = items[pager.currentPage.coerceIn(items.indices)]
        Row(Modifier.fillMaxWidth().padding(4.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) {
            IconButton(close) { Icon(Icons.Outlined.Close, "닫기", tint = Color.White) }
            Text("${pager.currentPage + 1} / ${items.size}", color = Color.White, fontSize = 15.sp)
            Box(Modifier.size(48.dp))
        }
        HorizontalPager(pager, Modifier.weight(1f), userScrollEnabled = !zoomed, key = { items[it].id }) { i ->
            ZoomImage(items[i], Modifier.fillMaxSize()) { if (pager.settledPage == i) zoomed = it }
        }
        Column(Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 10.dp), Arrangement.spacedBy(3.dp)) {
            Text("${c.site ?: "사이트 없음"} · ${Naming.date(c.created)}", color = Color.White, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
            val book = lib.books.find { it.id == c.book }
            if (book != null) Text("스크랩북: ${book.name}", color = Color.White.copy(alpha = .6f), fontSize = 13.sp)
            c.page?.let { u -> Text(u.removePrefix("https://"), Modifier.clickable { openOutside(context, u) }.padding(vertical = 4.dp), color = Color(0xFF6FD3F2), fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis) }
            if (c.memo.isNotEmpty()) Text(c.memo, color = Color.White.copy(alpha = .85f), fontSize = 14.sp, maxLines = 3, overflow = TextOverflow.Ellipsis)
            if (c.tags.isNotEmpty()) Text(c.tags.joinToString(" ") { "#$it" }, color = Color(0xFFF39A4A), fontSize = 14.sp)
            Row(Modifier.padding(top = 4.dp)) {
                val name = book?.name ?: c.site ?: "I-grab"
                Action("공유", Icons.Outlined.Share, Modifier.weight(1f)) { Export.share(context, listOf(c), name) }
                Action("다운로드", Icons.Outlined.FileDownload, Modifier.weight(1f)) { Export.save(context, listOf(c), name) }
                Action("고치기", Icons.Outlined.Edit, Modifier.weight(1f)) { editing = c }
                Action("지우기", Icons.Outlined.Delete, Modifier.weight(1f)) { deleting = c }
            }
        }
    }
    editing?.let { EditCaptureDialog(it) { editing = null } }
    deleting?.let { c ->
        AlertDialog(
            onDismissRequest = { deleting = null },
            title = { Text("이 캡쳐를 지울까요?", fontSize = 19.sp, fontWeight = FontWeight.Bold) },
            text = { Text("지우면 되돌릴 수 없어요.") },
            confirmButton = { TextButton({ deleting = null; close(); Store.deleteCaptures(setOf(c.id)) }) { Text("지우기", color = Color(0xFFC62828)) } },
            dismissButton = { TextButton({ deleting = null }) { Text("취소") } },
        )
    }
}

@Composable
private fun Action(text: String, icon: ImageVector, modifier: Modifier, onClick: () -> Unit) =
    Column(modifier.clickable(onClick = onClick).padding(vertical = 10.dp), Arrangement.spacedBy(3.dp), Alignment.CenterHorizontally) {
        Icon(icon, null, tint = Color.White)
        Text(text, color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
    }

/** 캡쳐 정보 고치기(스크랩북 · 태그 · 메모 · 주소) */
@Composable
private fun EditCaptureDialog(c: Capture, onClose: () -> Unit) {
    var book by remember { mutableStateOf(c.book) }
    var tags by remember { mutableStateOf(c.tags.joinToString(" ")) }
    var memo by remember { mutableStateOf(c.memo) }
    var page by remember { mutableStateOf(c.page.orEmpty()) }
    AlertDialog(
        onDismissRequest = onClose,
        title = { Text("캡쳐 고치기", fontSize = 20.sp, fontWeight = FontWeight.Bold) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
                Chooser(book, listOf<Pair<String?, String>>(null to "스크랩북에 넣지 않음") + Store.lib.books.map { it.id to it.name }) { book = it }
                OutlinedTextField(tags, { tags = it }, label = { Text("태그 (띄어쓰기로 나눔)") }, singleLine = true)
                OutlinedTextField(memo, { memo = it }, label = { Text("메모") }, maxLines = 5)
                OutlinedTextField(page, { page = it }, label = { Text("페이지 주소") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri))
            }
        },
        confirmButton = {
            TextButton({
                val (b, t, m) = Triple(book, Naming.tags(tags), memo.trim())
                val p = page.trim().ifEmpty { null }
                Store.updateCapture(c.id) { copy(book = b, tags = t, memo = m, page = p) }
                onClose()
            }) { Text("저장") }
        },
        dismissButton = { TextButton(onClose) { Text("취소") } },
    )
}
