package com.kukkkuku.igrab

import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.OpenInBrowser
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.net.toUri

/** 한 줄 입력 칸 */
@Composable
fun Field(value: String, hint: String, modifier: Modifier = Modifier, back: Color = Color.White, url: Boolean = false, onGo: () -> Unit = {}, onChange: (String) -> Unit) {
    Row(modifier.fillMaxWidth().height(48.dp).background(back, RoundedCornerShape(12.dp)).padding(start = 14.dp), verticalAlignment = Alignment.CenterVertically) {
        BasicTextField(
            value, onChange, Modifier.weight(1f), singleLine = true, textStyle = TextStyle(color = Tone.ink, fontSize = 16.sp), cursorBrush = SolidColor(Tone.clay),
            keyboardOptions = KeyboardOptions(keyboardType = if (url) KeyboardType.Uri else KeyboardType.Text, imeAction = if (url) ImeAction.Go else ImeAction.Search),
            keyboardActions = KeyboardActions(onGo = { onGo() }, onSearch = { defaultKeyboardAction(ImeAction.Done) }),
            decorationBox = { inner -> Box { if (value.isEmpty()) Text(hint, color = Tone.dim, fontSize = 16.sp, maxLines = 1); inner() } },
        )
        if (value.isNotEmpty()) IconButton({ onChange("") }) { Icon(Icons.Outlined.Close, "지우기", Modifier.size(18.dp), tint = Tone.dim) }
    }
}

fun openOutside(context: Context, url: String) {
    runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, url.toUri())) }.onFailure { App.show("열 수 있는 브라우저가 없어요") }
}

/** 사이트 목록: 맨 위에서 링크로 열고, 그 아래 추천 사이트 */
@Composable
fun SitesScreen() {
    val lib = Store.lib
    val shown = lib.sites.filter { !it.hidden }.sortedBy { it.order }
    var category by remember { mutableStateOf("") }
    var editing by remember { mutableStateOf<Site?>(null) }
    var adding by remember { mutableStateOf(false) }
    val categories = shown.map { it.category }.distinct()
    // 고른 분류의 마지막 사이트를 숨기면 전체로 돌아간다
    val current = category.takeIf { it in categories }.orEmpty()

    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp, 0.dp, 16.dp, 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item { Title("사이트") }
        lib.books.find { it.id == App.target }?.let { b ->
            item {
                Row(Modifier.fillMaxWidth().background(Tone.claySoft, RoundedCornerShape(12.dp)).padding(start = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("담을 스크랩북: ${b.name}", Modifier.weight(1f), fontSize = 14.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    TextButton({ App.target = null }) { Text("그만 담기") }
                }
            }
        }
        item { LinkBox() }
        item { Text("추천 사이트", Modifier.padding(top = 8.dp), fontSize = 17.sp, fontWeight = FontWeight.Bold) }
        item {
            ChipRow {
                Chip("전체", current.isEmpty()) { category = "" }
                categories.forEach { c -> Chip(c, current == c) { category = c } }
            }
        }
        items(shown.filter { current.isEmpty() || it.category == current }, key = { it.id }) { s -> SiteRow(s, lib.captures.count { it.site == s.name }) { editing = s } }
        item { DashedButton("+ 사이트 추가", Modifier.fillMaxWidth().height(52.dp)) { adding = true } }
    }
    editing?.let { SiteDialog(it) { editing = null } }
    if (adding) SiteDialog(null) { adding = false }
}

@Composable
private fun LinkBox() {
    val context = LocalContext.current
    val focus = LocalFocusManager.current
    var link by remember { mutableStateOf("") }
    var error by remember { mutableStateOf("") }
    fun open(text: String) {
        val u = Naming.firstUrl(text)
        if (u == null) { link = text; error = "사이트 주소를 찾지 못했어요. 예: cosmos.so"; return }
        error = ""
        link = ""
        focus.clearFocus()
        // 목록에 있는 사이트의 링크면 그 이름으로 담는다. 목록에는 넣지 않는다(메뉴에서 따로 추가)
        val known = Store.lib.sites.find { Naming.siteHost(it.url) == Naming.siteHost(u) }
        App.browsing = Site(name = known?.name ?: Naming.host(u), url = u, category = known?.category ?: "기타")
    }
    Column(Modifier.fillMaxWidth().background(Color.White, RoundedCornerShape(16.dp)).padding(14.dp), Arrangement.spacedBy(10.dp)) {
        Text("링크로 열기", fontSize = 17.sp, fontWeight = FontWeight.Bold)
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            Field(link, "주소를 넣으세요", Modifier.weight(1f), Tone.bg, url = true, onGo = { open(link) }) { link = it; error = "" }
            Button(
                {
                    if (link.isNotEmpty()) open(link)
                    else {
                        val clip = context.getSystemService(ClipboardManager::class.java).primaryClip
                        val text = if (clip != null && clip.itemCount > 0) clip.getItemAt(0).coerceToText(context).toString() else ""
                        if (text.isBlank()) error = "복사한 주소가 없어요." else open(text)
                    }
                },
                Modifier.height(48.dp), shape = RoundedCornerShape(12.dp), colors = ButtonDefaults.buttonColors(containerColor = Tone.ink), contentPadding = PaddingValues(horizontal = 16.dp),
            ) { Text(if (link.isEmpty()) "붙여넣기" else "열기", fontWeight = FontWeight.SemiBold) }
        }
        if (error.isNotEmpty()) Text(error, color = Color(0xFFC62828), fontSize = 13.sp)
    }
}

@Composable
private fun SiteRow(s: Site, count: Int, onEdit: () -> Unit) {
    val context = LocalContext.current
    var menu by remember { mutableStateOf(false) }
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Color.White).clickable { App.browsing = s }.padding(start = 12.dp, top = 10.dp, bottom = 10.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        Box(Modifier.size(44.dp).background(Tone.pastel(s.name), RoundedCornerShape(14.dp)), Alignment.Center) {
            Text(s.name.removePrefix("The ").take(1).uppercase(), fontSize = 19.sp, fontWeight = FontWeight.Bold, color = Tone.ink.copy(alpha = .8f))
        }
        Column(Modifier.weight(1f)) {
            Text(s.name, fontSize = 16.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Row {
                Text(s.category, color = Tone.clay, fontSize = 12.sp, fontWeight = FontWeight.Bold, maxLines = 1)
                Text(" · " + s.note.ifEmpty { Naming.host(s.url) }, color = Tone.dim, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
        if (count > 0) Text("${count}장", Modifier.background(Tone.claySoft, CircleShape).padding(horizontal = 8.dp, vertical = 2.dp), color = Tone.clay, fontSize = 12.sp, fontWeight = FontWeight.Bold)
        Box {
            IconButton({ menu = true }) { Icon(Icons.Filled.MoreHoriz, "「${s.name}」 더 보기", tint = Tone.dim) }
            DropdownMenu(menu, { menu = false }) {
                Item("고치기", Icons.Outlined.Edit) { menu = false; onEdit() }
                Item("브라우저로 열기", Icons.Outlined.OpenInBrowser) { menu = false; openOutside(context, s.url) }
                Item(if (s.builtin) "목록에서 숨기기" else "지우기", Icons.Outlined.Delete, danger = true) {
                    menu = false
                    if (s.builtin) Store.updateSite(s.id) { copy(hidden = true) } else Store.edit { copy(sites = sites.filter { it.id != s.id }) }
                }
            }
        }
    }
}

@Composable
private fun SiteDialog(site: Site?, onClose: () -> Unit) {
    var url by remember { mutableStateOf(site?.url.orEmpty()) }
    var name by remember { mutableStateOf(site?.name.orEmpty()) }
    var category by remember { mutableStateOf(site?.category.orEmpty()) }
    var note by remember { mutableStateOf(site?.note.orEmpty()) }
    var error by remember { mutableStateOf(false) }
    AlertDialog(
        onDismissRequest = onClose,
        title = { Text(if (site == null) "사이트 추가" else "사이트 고치기", fontSize = 20.sp, fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                OutlinedTextField(url, { url = it; error = false }, label = { Text("주소 (예: savee.com)") }, singleLine = true, isError = error, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri))
                if (error) Text("사이트 주소를 확인해 주세요.", color = Color(0xFFC62828), fontSize = 13.sp)
                OutlinedTextField(name, { name = it }, label = { Text("이름 (비워 두면 주소로)") }, singleLine = true)
                OutlinedTextField(category, { category = it }, label = { Text("분류 (예: 웹 디자인)") }, singleLine = true)
                OutlinedTextField(note, { note = it }, label = { Text("한 줄 설명") }, singleLine = true)
            }
        },
        confirmButton = {
            TextButton({
                val u = Naming.normalize(url)
                if (u == null) { error = true; return@TextButton }
                val n = name.trim().ifEmpty { Naming.host(u) }
                val c = category.trim().ifEmpty { "기타" }
                val d = note.trim()
                if (site != null) Store.updateSite(site.id) { copy(name = n, url = u, category = c, note = d) }
                else addSite(Site(name = n, url = u, category = c, note = d))
                onClose()
            }) { Text("저장") }
        },
        dismissButton = { TextButton(onClose) { Text("취소") } },
    )
}

fun addSite(s: Site) = Store.edit { copy(sites = sites + s.copy(id = newId(), order = (sites.maxOfOrNull { it.order } ?: 0) + 1)) }
