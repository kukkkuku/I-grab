package com.kukkkuku.igrab

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.DriveFileMove
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.FileDownload
import androidx.compose.material.icons.outlined.KeyboardArrowDown
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage

/** 큰 제목과 오른쪽 단추 */
@Composable
fun Title(text: String, actions: @Composable RowScope.() -> Unit = {}) {
    Row(Modifier.fillMaxWidth().heightIn(min = 56.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(text, fontSize = 28.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
        actions()
    }
}

@Composable
fun Label(text: String, modifier: Modifier = Modifier) = Text(text, modifier, color = Tone.dim, fontSize = 14.sp, fontWeight = FontWeight.Bold)

@Composable
fun Chip(text: String, on: Boolean, tag: Boolean = false, onClick: () -> Unit) {
    val back = if (on) (if (tag) Tone.clay else Tone.ink) else if (tag) Tone.claySoft else Color.White
    Text(
        text, color = if (on) Color.White else if (tag) Tone.clay else Tone.ink, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, maxLines = 1,
        modifier = Modifier.clip(CircleShape).background(back).clickable(onClick = onClick).padding(horizontal = 14.dp, vertical = 9.dp),
    )
}

@Composable
fun ChipRow(content: @Composable RowScope.() -> Unit) =
    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), Arrangement.spacedBy(6.dp), content = content)

/** 두 칸짜리 보기 전환 */
@Composable
fun <T> Switcher(value: T, options: List<Triple<T, String, ImageVector>>, modifier: Modifier = Modifier, showText: Boolean = true, onChange: (T) -> Unit) {
    Row(modifier.clip(RoundedCornerShape(12.dp)).background(Color(0xFFE3E0DA)).padding(3.dp)) {
        options.forEach { (v, label, icon) ->
            Row(
                (if (showText) Modifier.weight(1f) else Modifier.width(46.dp)).clip(RoundedCornerShape(10.dp))
                    .background(if (v == value) Color.White else Color.Transparent).clickable { onChange(v) }.padding(vertical = 9.dp),
                Arrangement.Center, Alignment.CenterVertically,
            ) {
                Icon(icon, if (showText) null else label, Modifier.size(18.dp))
                if (showText) Text(label, Modifier.padding(start = 6.dp), fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
            }
        }
    }
}

@Composable
fun Item(text: String, icon: ImageVector? = null, enabled: Boolean = true, danger: Boolean = false, onClick: () -> Unit) = DropdownMenuItem(
    text = { Text(text, color = if (danger) Color(0xFFC62828) else Color.Unspecified) },
    leadingIcon = icon?.let { { Icon(it, null, tint = if (danger) Color(0xFFC62828) else MaterialTheme.colorScheme.primary) } },
    enabled = enabled, onClick = onClick,
)

/** 스크랩북 ⋯ 메뉴(책장 · 스크랩북 안에서 같이 쓴다) */
@Composable
fun BookMenu(book: Book, open: Boolean, onClose: () -> Unit, onEdit: () -> Unit, onDelete: () -> Unit) {
    val context = LocalContext.current
    DropdownMenu(open, onClose) {
        val items = Store.lib.of(book.id)
        Item("전체 공유 (${items.size}장)", Icons.Outlined.Share, items.isNotEmpty()) { onClose(); Export.share(context, items, book.name) }
        Item("전체 갤러리에 다운로드", Icons.Outlined.FileDownload, items.isNotEmpty()) { onClose(); Export.save(context, items, book.name) }
        Item("이름 · 폴더 바꾸기", Icons.Outlined.Edit) { onClose(); onEdit() }
        Item("스크랩북 지우기", Icons.Outlined.Delete, danger = true) { onClose(); onDelete() }
    }
}

/** 스크랩북 표지: 왼쪽 책등 + 맨 앞 캡쳐 + 제목 */
@Composable
fun BookCover(book: Book, modifier: Modifier = Modifier) {
    val items = Store.lib.of(book.id)
    Box(
        modifier.fillMaxWidth().aspectRatio(3f / 4f).shadow(5.dp, RoundedCornerShape(3.dp, 9.dp, 9.dp, 3.dp))
            .clip(RoundedCornerShape(3.dp, 9.dp, 9.dp, 3.dp)).background(Tone.pastel(book.name)),
    ) {
        items.firstOrNull()?.let { AsyncImage(it.thumb, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop, alignment = Alignment.TopCenter) }
        Box(Modifier.fillMaxSize().background(Brush.verticalGradient(0.5f to Color.Transparent, 1f to Color.Black.copy(alpha = .65f))))
        Row(Modifier.fillMaxHeight()) {
            Box(Modifier.width(8.dp).fillMaxHeight().background(Tone.spine(book.id)))
            Box(Modifier.width(6.dp).fillMaxHeight().background(Brush.horizontalGradient(listOf(Color.Black.copy(alpha = .25f), Color.Transparent))))
        }
        Column(Modifier.align(Alignment.BottomStart).padding(start = 14.dp, end = 8.dp, bottom = 8.dp)) {
            Text(book.name, color = Color.White, fontSize = 15.sp, lineHeight = 19.sp, fontWeight = FontWeight.Bold, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text("${items.size}장", color = Color.White.copy(alpha = .8f), fontSize = 12.sp, lineHeight = 15.sp)
        }
    }
}

/** 캡쳐 카드. 누르면 크게 보기, 꾹 누르면 공유 · 다운로드 · 옮기기 */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun CaptureCard(c: Capture, modifier: Modifier = Modifier, onOpen: () -> Unit) {
    val context = LocalContext.current
    val haptic = LocalHapticFeedback.current
    var menu by remember { mutableStateOf(false) }
    var moving by remember { mutableStateOf(false) }
    val name = Store.lib.books.find { it.id == c.book }?.name ?: c.site ?: "I-grab"
    Box(modifier) {
        Column(
            Modifier.clip(RoundedCornerShape(14.dp)).background(Color.White).border(BorderStroke(1.dp, Color.Black.copy(alpha = .06f)), RoundedCornerShape(14.dp))
                .combinedClickable(onLongClick = { haptic.performHapticFeedback(HapticFeedbackType.LongPress); menu = true }, onClick = onOpen),
        ) {
            AsyncImage(c.thumb, "캡쳐 ${c.site.orEmpty()}", Modifier.fillMaxWidth().aspectRatio(3f / 4f).background(Color(0x1F808080)), contentScale = ContentScale.Crop, alignment = Alignment.TopCenter)
            Column(Modifier.fillMaxWidth().heightIn(min = 44.dp).padding(horizontal = 10.dp, vertical = 7.dp)) {
                Text(c.site ?: "사이트 없음", color = Tone.dim, fontSize = 12.sp, lineHeight = 15.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (c.tags.isNotEmpty()) Text(c.tags.joinToString(" ") { "#$it" }, color = Tone.clay, fontSize = 12.sp, lineHeight = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                else if (c.memo.isNotEmpty()) Text(c.memo, color = Tone.dim, fontSize = 12.sp, lineHeight = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
        DropdownMenu(menu, { menu = false }) {
            Item("공유", Icons.Outlined.Share) { menu = false; Export.share(context, listOf(c), name) }
            Item("갤러리에 다운로드", Icons.Outlined.FileDownload) { menu = false; Export.save(context, listOf(c), name) }
            Item("다른 스크랩북으로 옮기기", Icons.AutoMirrored.Outlined.DriveFileMove) { menu = false; moving = true }
        }
    }
    if (moving) MoveDialog(c) { moving = false }
}

@Composable
private fun MoveDialog(c: Capture, onClose: () -> Unit) {
    val books = Store.lib.books
    var creating by remember { mutableStateOf(false) }
    if (creating) {
        NameDialog("새 스크랩북", c.site.orEmpty(), onClose = onClose) { name, _ ->
            val b = Book(name = name)
            Store.edit { copy(books = this.books + b) }
            Store.updateCapture(c.id) { copy(book = b.id) }
            App.show("「$name」을 만들고 넣었어요")
        }
        return
    }
    AlertDialog(
        onDismissRequest = onClose,
        title = { Text("어느 스크랩북으로 옮길까요?", fontSize = 19.sp, fontWeight = FontWeight.Bold) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                Pick("+ 새 스크랩북", false) { creating = true }
                books.forEach { b ->
                    Pick(b.name, b.id == c.book) { Store.updateCapture(c.id) { copy(book = b.id) }; App.show("「${b.name}」에 넣었어요"); onClose() }
                }
                if (c.book != null) Pick("스크랩북에서 빼기", false) { Store.updateCapture(c.id) { copy(book = null) }; onClose() }
            }
        },
        confirmButton = { TextButton(onClose) { Text("취소") } },
    )
}

@Composable
private fun Pick(text: String, on: Boolean, onClick: () -> Unit) = Text(
    text, color = if (on) Tone.clay else Tone.ink, fontSize = 16.sp, fontWeight = if (on) FontWeight.Bold else FontWeight.Normal,
    modifier = Modifier.fillMaxWidth().clickable(onClick = onClick).padding(vertical = 13.dp),
)

/** 고르기 칸(폴더 · 스크랩북) */
@Composable
fun <T> Chooser(value: T, options: List<Pair<T, String>>, modifier: Modifier = Modifier, onChange: (T) -> Unit) {
    var open by remember { mutableStateOf(false) }
    val scheme = MaterialTheme.colorScheme
    Box(modifier) {
        Row(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).border(1.dp, scheme.outline, RoundedCornerShape(10.dp)).clickable { open = true }.padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(options.find { it.first == value }?.second ?: options.first().second, Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis, color = scheme.onSurface)
            Icon(Icons.Outlined.KeyboardArrowDown, null, tint = scheme.onSurface)
        }
        DropdownMenu(open, { open = false }) { options.forEach { (v, t) -> Item(t) { open = false; onChange(v) } } }
    }
}

/** 이름 받기 창(새 폴더 · 새 스크랩북 · 이름 바꾸기 · 합치기) */
@Composable
fun NameDialog(
    title: String, initial: String, shelf: String? = null, pickShelf: Boolean = false,
    removeLabel: String? = null, onRemove: () -> Unit = {}, onClose: () -> Unit, onSave: (String, String?) -> Unit,
) {
    var name by remember { mutableStateOf(initial) }
    var where by remember { mutableStateOf(shelf) }
    AlertDialog(
        onDismissRequest = onClose,
        title = { Text(title, fontSize = 20.sp, fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedTextField(name, { name = it }, Modifier.fillMaxWidth(), label = { Text("이름") }, singleLine = true)
                if (pickShelf && Store.lib.shelves.isNotEmpty())
                    Chooser(where, listOf<Pair<String?, String>>(null to "폴더 밖") + Store.lib.shelves.map { it.id to it.name }) { where = it }
                if (removeLabel != null) TextButton({ onRemove(); onClose() }) { Text(removeLabel, color = Color(0xFFC62828)) }
            }
        },
        confirmButton = { TextButton({ onSave(name.trim(), where); onClose() }, enabled = name.isNotBlank()) { Text("저장") } },
        dismissButton = { TextButton(onClose) { Text("취소") } },
    )
}

@Composable
fun EditBookDialog(b: Book, onClose: () -> Unit) =
    NameDialog("스크랩북 고치기", b.name, b.shelf, pickShelf = true, onClose = onClose) { n, s -> Store.updateBook(b.id) { copy(name = n, shelf = s) } }

@Composable
fun DeleteBookDialog(b: Book, onClose: () -> Unit) {
    val n = Store.lib.of(b.id).size
    fun remove(all: Boolean) {
        onClose()
        Store.deleteBook(b.id, all)
        if (App.target == b.id) App.target = null
        if (App.book == b.id) App.book = null
        App.show("「${b.name}」 스크랩북${if (all && n > 0) "과 캡쳐 ${n}장" else ""}을 지웠어요")
    }
    AlertDialog(
        onDismissRequest = onClose,
        title = { Text("「${b.name}」 스크랩북을 지울까요?", fontSize = 19.sp, fontWeight = FontWeight.Bold) },
        text = { Text(if (n == 0) "빈 스크랩북이에요." else "스크랩북만 지우면 캡쳐 ${n}장은 「스크랩북에 넣지 않은 캡쳐」로 남아요. 캡쳐까지 지우면 되돌릴 수 없어요.") },
        confirmButton = {
            Column(horizontalAlignment = Alignment.End) {
                TextButton({ remove(false) }) { Text(if (n == 0) "지우기" else "스크랩북만 지우기") }
                if (n > 0) TextButton({ remove(true) }) { Text("캡쳐 ${n}장까지 모두 지우기", color = Color(0xFFC62828)) }
                TextButton(onClose) { Text("취소") }
            }
        },
    )
}

@Composable
fun DashedButton(text: String, modifier: Modifier = Modifier, onClick: () -> Unit) = Box(
    modifier.clip(RoundedCornerShape(12.dp)).border(1.5.dp, Tone.dim.copy(alpha = .4f), RoundedCornerShape(12.dp)).clickable(onClick = onClick).padding(8.dp),
    Alignment.Center,
) { Text(text, color = Tone.dim, fontSize = 14.sp, fontWeight = FontWeight.SemiBold) }

@Composable
fun Gap(h: Int) = Spacer(Modifier.height(h.dp))
