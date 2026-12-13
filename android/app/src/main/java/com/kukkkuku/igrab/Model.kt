package com.kukkkuku.igrab

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.util.AtomicFile
import android.util.Log
import android.util.Patterns
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.graphics.scale
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import java.io.File
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.UUID
import java.util.concurrent.Executors
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

// 폴더 › 스크랩북 › 캡쳐. 아이폰 앱과 같은 구조. 자료는 이 폰 안에만 둔다.

fun newId(): String = UUID.randomUUID().toString()
fun now(): Long = System.currentTimeMillis()

@Serializable
data class Shelf(val id: String = newId(), val name: String, val created: Long = now())

@Serializable
data class Book(val id: String = newId(), val name: String, val created: Long = now(), val shelf: String? = null)

@Serializable
data class Capture(
    val id: String = newId(),
    val width: Int,
    val height: Int,
    val site: String? = null,
    val siteUrl: String? = null,
    /** 찍은 페이지 주소 */
    val page: String? = null,
    /** 「그림 고르기」로 담은 그림의 원래 주소 */
    val imageUrl: String? = null,
    val memo: String = "",
    val tags: List<String> = emptyList(),
    val created: Long = now(),
    val book: String? = null,
) {
    val file: File get() = File(Store.images, "$id.jpg")
    val thumb: File get() = File(Store.images, "${id}_t.jpg")
}

@Serializable
data class Site(
    val id: String = newId(),
    val name: String,
    val url: String,
    val category: String = "기타",
    val note: String = "",
    val order: Int = 0,
    val builtin: Boolean = false,
    val hidden: Boolean = false,
    /** 내장 사이트를 알아보는 이름(cosmos 등) */
    val key: String = "",
)

@Serializable
data class Library(
    val shelves: List<Shelf> = emptyList(),
    val books: List<Book> = emptyList(),
    val captures: List<Capture> = emptyList(),
    val sites: List<Site> = emptyList(),
) {
    /** 최근에 담은 것부터 */
    fun of(book: String?): List<Capture> = captures.filter { it.book == book }.sortedByDescending { it.created }
    val all: List<Capture> get() = captures.sortedByDescending { it.created }
}

/** 자료 보관: 목록은 library.json, 그림은 captures 폴더 */
object Store {
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }
    private val writer = Executors.newSingleThreadExecutor()
    private lateinit var file: AtomicFile
    lateinit var images: File
        private set

    var lib by mutableStateOf(Library())
        private set

    fun open(context: Context) {
        images = File(context.filesDir, "captures").apply { mkdirs() }
        val started = now()
        val f = File(context.filesDir, "library.json")
        file = AtomicFile(f)
        if (f.exists()) {
            try {
                val read = json.decodeFromString<Library>(String(file.readFully()))
                lib = read
                // 담다가 저장하지 않고 앱이 꺼졌을 때 남은 그림 파일을 치운다
                // 못 읽은 목록이 남아 있으면 되살릴 때 쓸 그림일 수 있어 그대로 둔다
                if (context.filesDir.list().orEmpty().none { it.startsWith("library-broken") }) writer.execute {
                    val keep = read.captures.flatMap { listOf(it.file.name, it.thumb.name) }.toSet()
                    images.listFiles()?.filter { it.name !in keep && it.lastModified() < started }?.forEach { it.delete() }
                }
            } catch (e: Exception) {
                // 못 읽은 목록을 빈 목록으로 덮어쓰지 않게 따로 남겨 둔다
                Log.e("IGrab", "library.json", e)
                f.copyTo(File(context.filesDir, "library-broken-${now()}.json"), overwrite = true)
            }
        }
        val have = lib.sites.map { it.key }.toSet()
        val missing = builtinSites.filter { it.key !in have }
        if (missing.isNotEmpty()) edit { copy(sites = sites + missing) }
    }

    fun edit(change: Library.() -> Library) {
        val next = lib.change()
        lib = next
        writer.execute {
            val out = file.startWrite()
            try {
                out.write(json.encodeToString(next).toByteArray())
                file.finishWrite(out)
            } catch (e: Exception) {
                Log.e("IGrab", "save", e)
                file.failWrite(out)
            }
        }
    }

    /** 그림을 파일로 적어 둔다. 아직 목록에는 없다(add로 넣는다). 못 적으면 null */
    suspend fun prepare(image: Bitmap, page: String? = null, imageUrl: String? = null): Capture? = withContext(Dispatchers.IO) {
        val img = Pictures.prepare(image)
        val c = Capture(width = img.width, height = img.height, page = page, imageUrl = imageUrl)
        try {
            Pictures.write(img, c.file, 88)
            Pictures.write(Pictures.thumbnail(img), c.thumb, 78)
            c
        } catch (e: Exception) {
            Log.e("IGrab", "prepare", e)
            discard(listOf(c))
            null
        }
    }

    /** 담지 않기로 한 그림의 파일을 치운다 */
    fun discard(list: List<Capture>) = writer.execute { list.forEach { it.file.delete(); it.thumb.delete() } }

    /** 적어 둔 그림을 목록에 넣는다. 먼저 고른 것이 앞에 온다 */
    fun add(list: List<Capture>, site: Site?, book: Book?, memo: String = "", tags: List<String> = emptyList()) {
        val base = now()
        val made = list.mapIndexed { i, c -> c.copy(site = site?.name, siteUrl = site?.url, memo = memo, tags = tags, created = base - i, book = book?.id) }
        edit { copy(captures = captures + made, books = if (book == null || books.any { it.id == book.id }) books else books + book) }
    }

    fun deleteCaptures(ids: Set<String>) {
        val gone = lib.captures.filter { it.id in ids }
        edit { copy(captures = captures.filter { it.id !in ids }) }
        discard(gone)
    }

    /** withCaptures가 아니면 캡쳐는 스크랩북 밖에 남는다 */
    fun deleteBook(id: String, withCaptures: Boolean) {
        if (withCaptures) deleteCaptures(lib.captures.filter { it.book == id }.map { it.id }.toSet())
        edit { copy(books = books.filter { it.id != id }, captures = captures.map { if (it.book == id) it.copy(book = null) else it }) }
    }

    fun updateBook(id: String, change: Book.() -> Book) = edit { copy(books = books.map { if (it.id == id) it.change() else it }) }
    fun updateCapture(id: String, change: Capture.() -> Capture) = edit { copy(captures = captures.map { if (it.id == id) it.change() else it }) }
    fun updateSite(id: String, change: Site.() -> Site) = edit { copy(sites = sites.map { if (it.id == id) it.change() else it }) }
}

object Pictures {
    /** 긴 변 3600px 이하로. 세로로 긴 페이지 전체 캡쳐는 글자가 읽히게 8192px까지 둔다 */
    fun prepare(src: Bitmap): Bitmap {
        val long = max(src.width, src.height)
        val limit = if (src.height > src.width * 3) 8192 else 3600
        return flat(if (long > limit) resize(src, limit.toFloat() / long) else src)
    }

    fun thumbnail(src: Bitmap): Bitmap {
        val small = if (src.width > 600) resize(src, 600f / src.width) else src
        // 카드는 3:4로 위쪽만 보여 주므로 아주 긴 그림은 위쪽만 남긴다
        val h = min(small.height, small.width * 2)
        return if (h < small.height) Bitmap.createBitmap(small, 0, 0, small.width, h) else small
    }

    private fun resize(b: Bitmap, k: Float) = b.scale(max(1, (b.width * k).roundToInt()), max(1, (b.height * k).roundToInt()))

    /** 투명한 곳을 바탕색으로 채운다(JPEG는 투명을 못 담는다) */
    fun flat(b: Bitmap, back: Int = Color.WHITE): Bitmap {
        if (!b.hasAlpha()) return b
        val out = Bitmap.createBitmap(b.width, b.height, Bitmap.Config.ARGB_8888)
        Canvas(out).apply { drawColor(back); drawBitmap(b, 0f, 0f, null) }
        out.setHasAlpha(false)
        return out
    }

    fun write(b: Bitmap, to: File, quality: Int) {
        to.outputStream().use { check(b.compress(Bitmap.CompressFormat.JPEG, quality, it)) }
    }
}

object Naming {
    /** 같은 이름이 있으면 뒤에 2, 3… */
    fun unique(name: String, taken: List<String>): String {
        if (name !in taken) return name
        var i = 2
        while ("$name $i" in taken) i++
        return "$name $i"
    }

    fun dateBook(): String = Calendar.getInstance().let { "스크랩 ${it.get(Calendar.MONTH) + 1}.${it.get(Calendar.DAY_OF_MONTH)}" }

    fun date(t: Long): String = SimpleDateFormat("yyyy.MM.dd", Locale.KOREA).format(Date(t))

    fun tags(text: String): List<String> = text.split(' ', ',', '#', '\n').filter { it.isNotBlank() }.distinct().sorted()

    fun host(url: String?): String = runCatching { java.net.URI(url ?: "").host }.getOrNull().orEmpty().removePrefix("www.")

    /** 나라별 · 휴대폰용 앞부분을 뗀 주소(kr.pinterest.com과 www.pinterest.com은 같은 사이트) */
    fun siteHost(url: String?): String {
        val h = host(url)
        val p = h.split('.')
        return if (p.size > 2 && p[0].length <= 2) p.drop(1).joinToString(".") else h
    }

    /** 글 속의 첫 링크(앱에서 공유한 「제목 + 주소」를 그대로 붙여도 된다) */
    fun firstUrl(text: String): String? {
        Regex("""https?://[^\s<>"']+""", RegexOption.IGNORE_CASE).find(text)?.let { return it.value.trimEnd('.', ',', ')', '」') }
        val m = Patterns.WEB_URL.matcher(text)
        return if (m.find()) normalize(m.group()) else null
    }

    /** 주소 앞에 https:// 가 없으면 붙인다 */
    fun normalize(raw: String): String? {
        val s = raw.trim()
        if (s.isEmpty()) return null
        val u = if (s.startsWith("http", ignoreCase = true)) s else "https://$s"
        return if (host(u).contains('.')) u else null
    }
}

/** 처음부터 들어 있는 사이트(아이폰 앱과 같은 목록) */
val builtinSites: List<Site> = listOf(
    listOf("cosmos", "Cosmos", "https://www.cosmos.so/", "고감도 이미지", "취향 좋은 이미지를 모아 무드보드 만들기"),
    listOf("tbi", "The Brand Identity", "https://the-brandidentity.com/", "로고", "그래픽 · 아이덴티티 작업 큐레이션"),
    listOf("tagwalk", "Tagwalk", "https://www.tag-walk.com/", "패션 트렌드", "런웨이 룩을 키워드로 찾는 패션 검색"),
    listOf("sos", "Site of Sites", "https://www.siteofsites.co/", "웹 디자인", "매주 골라 올리는 웹사이트 아카이브"),
    listOf("brandnew", "Brand New", "https://www.underconsideration.com/brandnew/", "브랜딩", "새 로고 · 리브랜딩 소개와 비평"),
    listOf("designreviewed", "Design Reviewed", "https://www.designreviewed.com/", "트렌드 디깅", "150년 그래픽 디자인 자료 아카이브"),
    listOf("dieline", "Dieline", "https://thedieline.com/", "패키지 디자인", "패키지 디자인 소식 · 사례"),
    listOf("mobbin", "Mobbin", "https://mobbin.com/", "앱 UI", "실제 앱 화면 · 흐름 모음"),
    listOf("awwwards", "Awwwards", "https://www.awwwards.com/", "웹 디자인", "웹 디자인 어워드 · 오늘의 사이트"),
    listOf("arena", "Are.na", "https://www.are.na/", "고감도 이미지", "링크 · 이미지를 채널로 모으는 리서치 도구"),
    listOf("pinterest", "Pinterest", "https://www.pinterest.com/ideas/", "고감도 이미지", "주제별로 이미지를 찾아 모으기"),
    listOf("fontsinuse", "Fonts In Use", "https://fontsinuse.com/", "타이포그래피", "실제 작업에 쓰인 서체 모음"),
    listOf("notefolio", "노트폴리오", "https://notefolio.net/", "국내 작업", "국내 디자이너 포트폴리오"),
    listOf("logobook", "Logobook", "https://logobook.com/", "로고", "글자 · 동물 · 자연 등 모양별 로고"),
    listOf("bpando", "BP&O", "https://bpando.org/", "브랜딩", "브랜드 · 패키지 사례와 해설"),
    listOf("recent", "Recent", "https://recent.design/", "웹 디자인", "매일 골라 올리는 웹 · UI · 브랜딩"),
    listOf("designspiration", "Designspiration", "https://www.designspiration.com/", "고감도 이미지", "색으로도 찾는 디자인 이미지"),
).mapIndexed { i, s -> Site(id = s[0], key = s[0], name = s[1], url = s[2], category = s[3], note = s[4], order = i + 1, builtin = true) }
