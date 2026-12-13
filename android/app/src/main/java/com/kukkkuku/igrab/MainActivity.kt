package com.kukkkuku.igrab

import android.app.Application
import android.os.Bundle
import android.webkit.WebView
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.GridView
import androidx.compose.material.icons.outlined.Language
import androidx.compose.material.icons.outlined.PhotoAlbum
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.view.WindowCompat
import coil.ImageLoader
import coil.ImageLoaderFactory
import coil.decode.SvgDecoder
import kotlinx.coroutines.delay

class IGrabApp : Application(), ImageLoaderFactory {
    override fun onCreate() {
        super.onCreate()
        Store.open(this)
        // 「페이지 전체」를 찍으려면 화면 밖까지 그리게 해야 한다. 첫 WebView를 만들기 전에만 켤 수 있다
        WebView.enableSlowWholeDocumentDraw()
    }

    override fun newImageLoader() = ImageLoader.Builder(this).components { add(SvgDecoder.Factory()) }.build()
}

/** 크게 보기: 보여 줄 캡쳐들과 시작 자리 */
class Viewing(val ids: List<String>, val index: Int)

/** 앱 전체에서 같이 쓰는 상태: 어느 화면인지, 담을 스크랩북, 짧은 알림 */
object App {
    var tab by mutableIntStateOf(0)
    var shelf by mutableStateOf<String?>(null)
    var book by mutableStateOf<String?>(null)
    var viewing by mutableStateOf<Viewing?>(null)
    var browsing by mutableStateOf<Site?>(null)
    /** 스크랩북 안에서 「사이트에서 담기」를 누르면 여기에 그 스크랩북을 둔다 */
    var target by mutableStateOf<String?>(null)
    var toast by mutableStateOf<String?>(null)

    fun show(text: String) { toast = text }
}

object Tone {
    val clay = Color(0xFFC4532F)
    val claySoft = Color(0xFFF6E3DA)
    val ink = Color(0xFF1D1D1F)
    val paper = Color(0xFFFBFAF7)
    val page = Color(0xFFFBF8F2)
    val bg = Color(0xFFF3F1EC)
    val dim = Color(0xFF77757A)

    // 사이트 캡쳐 화면(다크)
    val night = Color(0xFF171A21)
    val nightField = Color(0xFF313747)
    val nightLine = Color(0xFF404759)
    val nightIcon = Color(0xFFB4BCD0)

    private val spines = listOf(0xFFC4542E, 0xFF2E4F70, 0xFF4F6B3B, 0xFF7A4A6B, 0xFF997A2E, 0xFF405959, 0xFF6B4A3B, 0xFF2E2E2E).map { Color(it) }
    private val pastels = listOf(0xFFE8D6C2, 0xFFD6E3D1, 0xFFD4DBEB, 0xFFF0D6DB, 0xFFE8E0C4, 0xFFD9D4EB).map { Color(it) }
    private fun pick(s: String, from: List<Color>) = from[Math.floorMod(s.hashCode(), from.size)]
    fun spine(s: String) = pick(s, spines)
    fun pastel(s: String) = pick(s, pastels)
}

private val light = lightColorScheme(
    primary = Tone.clay, onPrimary = Color.White, secondaryContainer = Tone.claySoft, onSecondaryContainer = Tone.ink,
    background = Tone.bg, onBackground = Tone.ink, surface = Tone.bg, onSurface = Tone.ink, onSurfaceVariant = Tone.dim,
    surfaceContainerLow = Color.White, surfaceContainer = Color.White, surfaceContainerHigh = Color.White, surfaceContainerHighest = Color.White,
)
private val dark = darkColorScheme(
    primary = Color(0xFFE8835F), onPrimary = Tone.night, background = Tone.night, onBackground = Color.White,
    surface = Tone.night, onSurface = Color.White, onSurfaceVariant = Tone.nightIcon, outline = Tone.nightLine,
    surfaceContainerLow = Tone.night, surfaceContainer = Tone.nightField, surfaceContainerHigh = Tone.nightField, surfaceContainerHighest = Tone.nightField,
)

@Composable
fun LightTheme(content: @Composable () -> Unit) = MaterialTheme(colorScheme = light, content = content)

@Composable
fun DarkTheme(content: @Composable () -> Unit) = MaterialTheme(colorScheme = dark, content = content)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            val darkBars = App.browsing != null || App.viewing != null
            SideEffect {
                WindowCompat.getInsetsController(window, window.decorView).apply {
                    isAppearanceLightStatusBars = !darkBars
                    isAppearanceLightNavigationBars = !darkBars
                }
            }
            LightTheme { Root() }
        }
    }
}

@Composable
private fun Root() {
    Box(Modifier.fillMaxSize().background(Tone.bg)) {
        Scaffold(
            containerColor = Tone.bg,
            bottomBar = {
                NavigationBar(containerColor = Tone.paper) {
                    listOf("스크랩북" to Icons.Outlined.PhotoAlbum, "사이트" to Icons.Outlined.Language, "전체" to Icons.Outlined.GridView).forEachIndexed { i, (label, icon) ->
                        NavigationBarItem(
                            selected = App.tab == i,
                            onClick = {
                                // 보고 있는 탭을 다시 누르면 처음 화면으로
                                if (App.tab == i) { App.book = null; App.shelf = null }
                                App.tab = i
                            },
                            icon = { Icon(icon, null) },
                            label = { Text(label) },
                            colors = NavigationBarItemDefaults.colors(selectedIconColor = Tone.clay, selectedTextColor = Tone.clay, indicatorColor = Tone.claySoft),
                        )
                    }
                }
            },
        ) { pad ->
            Box(Modifier.padding(pad)) {
                val lib = Store.lib
                val book = lib.books.find { it.id == App.book }
                val shelf = lib.shelves.find { it.id == App.shelf }
                when (App.tab) {
                    0 -> {
                        if (book != null) BookScreen(book) else ShelfScreen(shelf)
                        BackHandler(book != null || shelf != null) { if (book != null) App.book = null else App.shelf = null }
                    }
                    1 -> { SitesScreen(); BackHandler { App.tab = 0 } }
                    else -> { AllScreen(); BackHandler { App.tab = 0 } }
                }
            }
        }
        App.browsing?.let { BrowserScreen(it) }
        App.viewing?.let { ViewerScreen(it) }
        Toast()
    }
}

@Composable
private fun Toast() {
    val text = App.toast
    var last by remember { mutableStateOf("") }
    if (text != null) last = text
    LaunchedEffect(text) { if (text != null) { delay(2400); if (App.toast == text) App.toast = null } }
    AnimatedVisibility(text != null, enter = fadeIn(), exit = fadeOut()) {
        Box(Modifier.fillMaxSize().statusBarsPadding().padding(top = 8.dp, start = 20.dp, end = 20.dp), Alignment.TopCenter) {
            Text(
                last, color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.SemiBold,
                modifier = Modifier.background(Tone.ink, CircleShape).padding(horizontal = 16.dp, vertical = 10.dp),
            )
        }
    }
}
