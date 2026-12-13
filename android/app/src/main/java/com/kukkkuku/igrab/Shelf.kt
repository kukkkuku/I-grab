package com.kukkkuku.igrab

import android.content.Context
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyGridScope
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.grid.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.ViewList
import androidx.compose.material.icons.filled.Folder
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material.icons.outlined.CreateNewFolder
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.GridView
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage

/** 화면 보기 방식처럼 다음에 열어도 남는 작은 설정 */
@Composable
fun rememberPref(key: String, default: String): Pair<String, (String) -> Unit> {
    val prefs = LocalContext.current.getSharedPreferences("view", Context.MODE_PRIVATE)
    var v by remember(key) { mutableStateOf(prefs.getString(key, default) ?: default) }
    return v to { v = it; prefs.edit().putString(key, it).apply() }
}

private val full: (androidx.compose.foundation.lazy.grid.LazyGridItemSpanScope.() -> GridItemSpan) = { GridItemSpan(maxLineSpan) }

/** 캡쳐 카드 묶음. 격자의 한 줄에 화면 폭에 맞는 장 수가 들어간다 */
private fun LazyGridScope.cards(list: List<Capture>, span: Int) {
    val ids = list.map { it.id }
    itemsIndexed(list, key = { _, c -> c.id }, span = { _, _ -> GridItemSpan(span) }) { i, c -> CaptureCard(c) { App.viewing = Viewing(ids, i) } }
}

@Composable
fun CaptureGrid(list: List<Capture>, header: @Composable () -> Unit) {
    LazyVerticalGrid(
        GridCells.Adaptive(150.dp), Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp, 0.dp, 16.dp, 24.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp), horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item(span = full) { header() }
        cards(list, 1)
    }
}

/** 스크랩북 탭: 폴더 › 스크랩북 › 캡쳐. shelf가 있으면 그 폴더 안을 보여 준다 */
@Composable
fun ShelfScreen(shelf: Shelf?) {
    val lib = Store.lib
    val books = lib.books.filter { it.shelf == shelf?.id }.sortedBy { it.created }
    val loose = if (shelf == null) lib.of(null) else emptyList()
    val (mode, setMode) = rememberPref("shelf", "cover")
    val selected = remember { mutableStateListOf<String>() }
    var selecting by remember(shelf?.id) { mutableStateOf(false) }
    var dialog by remember { mutableStateOf<(@Composable () -> Unit)?>(null) }
    val close = { dialog = null }

    Column(Modifier.fillMaxSize()) {
        // 카드(150dp)와 표지(104dp)를 한 격자에 넣으려고 6칸으로 나눈다
        LazyVerticalGrid(
            GridCells.Fixed(6), Modifier.weight(1f), contentPadding = PaddingValues(16.dp, 0.dp, 16.dp, 24.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp), horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item(span = full) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    if (shelf != null) IconButton({ App.shelf = null }) { Icon(Icons.AutoMirrored.Outlined.ArrowBack, "뒤로") }
                    Title(shelf?.name ?: "스크랩북") {
                        if (shelf != null) IconButton({
                            dialog = {
                                NameDialog("폴더 고치기", shelf.name, removeLabel = "폴더 지우기(스크랩북은 남아요)", onRemove = {
                                    App.shelf = null
                                    Store.edit { copy(shelves = shelves.filter { it.id != shelf.id }, books = this.books.map { if (it.shelf == shelf.id) it.copy(shelf = null) else it }) }
                                }, onClose = close) { name, _ -> Store.edit { copy(shelves = shelves.map { if (it.id == shelf.id) it.copy(name = name) else it }) } }
                            }
                        }) { Icon(Icons.Outlined.Edit, "폴더 고치기") }
                    }
                }
            }
            if (shelf == null) {
                item(span = full) { Label("폴더") }
                items(lib.shelves, key = { it.id }, span = { GridItemSpan(2) }) { s ->
                    FolderItem(s.name, "${lib.books.count { it.shelf == s.id }}권", Tone.spine(s.id)) { App.shelf = s.id }
                }
                item(span = { GridItemSpan(2) }) {
                    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).clickable {
                        dialog = { NameDialog("새 폴더", "", onClose = close) { name, _ -> Store.edit { copy(shelves = shelves + Shelf(name = name)) } } }
                    }.padding(vertical = 6.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        Icon(Icons.Outlined.CreateNewFolder, null, Modifier.size(46.dp), tint = Tone.dim)
                        Label("새 폴더")
                    }
                }
            }
            item(span = full) {
                Row(Modifier.padding(top = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                    Label(if (shelf == null && books.isNotEmpty()) "스크랩북 · 폴더 밖" else "스크랩북", Modifier.weight(1f))
                    if (books.size > 1 && !selecting) TextButton({ selected.clear(); selecting = true }) { Text("합치기", fontWeight = FontWeight.SemiBold) }
                    Switcher(mode, listOf(Triple("cover", "표지로 보기", Icons.Outlined.GridView), Triple("list", "목록으로 보기", Icons.AutoMirrored.Outlined.ViewList)), showText = false, onChange = setMode)
                }
            }
            if (selecting) item(span = full) {
                Text("합칠 스크랩북을 순서대로 고르세요. 처음 고른 스크랩북으로 나머지 캡쳐가 모여요.", Modifier.background(Tone.claySoft, RoundedCornerShape(10.dp)).padding(10.dp), fontSize = 13.sp)
            }
            items(books, key = { it.id }, span = { GridItemSpan(if (mode == "cover") 2 else maxLineSpan) }) { b ->
                BookItem(b, mode == "cover", if (selecting) selected.indexOf(b.id) + 1 else null,
                    onClick = {
                        if (selecting) { if (!selected.remove(b.id)) selected.add(b.id) } else App.book = b.id
                    },
                    onEdit = { dialog = { EditBookDialog(b, close) } },
                    onDelete = { dialog = { DeleteBookDialog(b, close) } })
            }
            if (!selecting) item(span = { GridItemSpan(if (mode == "cover") 2 else maxLineSpan) }) {
                DashedButton("+ 새 스크랩북", if (mode == "cover") Modifier.fillMaxWidth().aspectRatio(3f / 4f) else Modifier.fillMaxWidth().height(56.dp)) {
                    dialog = { NameDialog("새 스크랩북", "", onClose = close) { name, _ -> Store.edit { copy(books = this.books + Book(name = name, shelf = shelf?.id)) } } }
                }
            }
            if (loose.isNotEmpty()) {
                item(span = full) {
                    Column(Modifier.padding(top = 8.dp)) {
                        Label("스크랩북에 넣지 않은 캡쳐 ${loose.size}")
                        Text("카드를 꾹 누르면 스크랩북으로 옮길 수 있어요.", color = Tone.dim, fontSize = 13.sp)
                    }
                }
                cards(loose, 3)
            }
        }
        if (selecting) Row(Modifier.fillMaxWidth().background(Tone.paper).padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
            TextButton({ selecting = false }) { Text("취소") }
            Button(
                {
                    val picked = selected.mapNotNull { id -> books.find { it.id == id } }
                    selecting = false
                    dialog = { MergeDialog(picked, close) }
                },
                Modifier.weight(1f).height(48.dp), enabled = selected.size > 1, shape = RoundedCornerShape(12.dp), colors = ButtonDefaults.buttonColors(containerColor = Tone.ink),
            ) { Text(if (selected.size < 2) "두 권 이상 고르세요" else "${selected.size}권을 1권으로 합치기") }
        }
    }
    dialog?.invoke()
}

@Composable
private fun MergeDialog(picked: List<Book>, onClose: () -> Unit) {
    val keep = picked.first()
    NameDialog("스크랩북 ${picked.size}권 합치기", keep.name, keep.shelf, pickShelf = true, onClose = onClose) { name, where ->
        val others = picked.drop(1).map { it.id }.toSet()
        Store.edit {
            copy(
                books = books.filter { it.id !in others }.map { if (it.id == keep.id) it.copy(name = name, shelf = where) else it },
                captures = captures.map { if (it.book in others) it.copy(book = keep.id) else it },
            )
        }
        App.show("${picked.size}권을 「$name」 1권으로 합쳤어요")
    }
}

@Composable
private fun FolderItem(name: String, count: String, tint: Color, onClick: () -> Unit) {
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).clickable(onClick = onClick).padding(vertical = 6.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Icon(Icons.Filled.Folder, null, Modifier.size(46.dp), tint = tint)
        Text(name, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
        Text(count, color = Tone.dim, fontSize = 12.sp)
    }
}

/** 표지 또는 목록 한 줄. number가 있으면 합치기에서 고르는 중(0 = 아직 안 고름) */
@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun BookItem(b: Book, cover: Boolean, number: Int?, onClick: () -> Unit, onEdit: () -> Unit, onDelete: () -> Unit) {
    var menu by remember { mutableStateOf(false) }
    val tap = Modifier.combinedClickable(onLongClick = { if (number == null) menu = true }, onClick = onClick)
    val more: @Composable (Modifier, Color, Color) -> Unit = { m, tint, back ->
        Box(m) {
            if (number == null) {
                Box(Modifier.size(44.dp).clickable { menu = true }, Alignment.Center) {
                    Box(Modifier.size(28.dp).background(back, CircleShape), Alignment.Center) { Icon(Icons.Filled.MoreHoriz, "「${b.name}」 더 보기", Modifier.size(18.dp), tint = tint) }
                }
                BookMenu(b, menu, { menu = false }, onEdit, onDelete)
            } else Box(Modifier.padding(8.dp).size(26.dp).background(if (number == 0) Color.Black.copy(alpha = .3f) else Tone.clay, CircleShape).border(2.dp, Color.White, CircleShape), Alignment.Center) {
                if (number > 0) Text("$number", color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.Bold)
            }
        }
    }
    if (cover) Box {
        BookCover(b, tap)
        more(Modifier.align(Alignment.TopEnd), Color.White, Color.Black.copy(alpha = .5f))
    } else {
        val items = Store.lib.of(b.id)
        val sites = items.mapNotNull { it.site }.distinct().sorted()
        Row(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Tone.paper).border(1.dp, Color.Black.copy(alpha = .08f), RoundedCornerShape(16.dp)).then(tap).height(100.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(Modifier.width(6.dp).fillMaxHeight().background(Tone.spine(b.id)))
            AsyncImage(items.firstOrNull()?.thumb, null, Modifier.padding(8.dp).size(62.dp, 84.dp).clip(RoundedCornerShape(6.dp)).background(Tone.pastel(b.name)), contentScale = ContentScale.Crop, alignment = Alignment.TopCenter)
            Column(Modifier.weight(1f).padding(start = 4.dp), Arrangement.spacedBy(2.dp)) {
                Text("${Naming.date(b.created)} 만듦" + if (sites.isEmpty()) "" else " · " + sites.take(2).joinToString(", "), color = Tone.dim, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(b.name, fontSize = 16.sp, fontWeight = FontWeight.Bold, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Text("캡쳐 ${items.size}장", Modifier.background(Tone.claySoft, CircleShape).padding(horizontal = 8.dp, vertical = 1.dp), color = Tone.clay, fontSize = 12.sp, fontWeight = FontWeight.Bold)
            }
            more(Modifier, Tone.dim, Color.Transparent)
        }
    }
}

/** 전체: 모든 캡쳐를 사이트 · 태그 · 글자로 걸러 보기 */
@Composable
fun AllScreen() {
    val all = Store.lib.all
    var query by remember { mutableStateOf("") }
    var site by remember { mutableStateOf("") }
    var tag by remember { mutableStateOf("") }
    var adding by remember { mutableStateOf(false) }
    val sites = all.mapNotNull { it.site }.distinct().sorted()
    val tags = all.flatMap { it.tags }.distinct().sorted()
    val q = query.trim().lowercase()
    val list = all.filter { c ->
        (site.isEmpty() || c.site == site) && (tag.isEmpty() || tag in c.tags) &&
            (q.isEmpty() || (c.tags + c.memo + c.site.orEmpty() + Store.lib.books.find { it.id == c.book }?.name.orEmpty()).any { q in it.lowercase() })
    }
    CaptureGrid(list) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Title("전체") { TextButton({ adding = true }) { Text("+ 사진 넣기", fontWeight = FontWeight.SemiBold) } }
            Field(query, "메모 · 태그 · 사이트 찾기") { query = it }
            if (sites.isNotEmpty()) ChipRow {
                Chip("모든 사이트", site.isEmpty()) { site = "" }
                sites.forEach { s -> Chip(s, site == s) { site = if (site == s) "" else s } }
            }
            if (tags.isNotEmpty()) ChipRow { tags.forEach { t -> Chip("#$t", tag == t, tag = true) { tag = if (tag == t) "" else t } } }
            if (list.isEmpty()) Text(if (all.isEmpty()) "아직 모은 캡쳐가 없어요." else "맞는 캡쳐가 없어요.", Modifier.padding(top = 60.dp).fillMaxWidth(), color = Tone.dim, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
            else Label("${list.size}장")
        }
    }
    if (adding) AddPhotosSheet(null) { adding = false }
}
