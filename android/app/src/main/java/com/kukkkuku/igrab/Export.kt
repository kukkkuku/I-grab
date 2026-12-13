package com.kukkkuku.igrab

import android.content.ClipData
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Environment
import android.provider.MediaStore
import android.util.Log
import androidx.core.content.FileProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File

/** 캡쳐 내보내기: 공유 창 열기 · 갤러리에 저장(한 장이든 스크랩북 전체든 같은 길) */
object Export {
    private val scope = MainScope()

    fun share(context: Context, captures: List<Capture>, name: String) {
        if (captures.isEmpty()) return
        scope.launch {
            try {
                val uris = withContext(Dispatchers.IO) {
                    val root = File(context.cacheDir, "share")
                    // 지난번에 공유한 파일은 받는 앱이 다 읽었을 만큼 지나면 치운다
                    root.listFiles()?.filter { now() - it.lastModified() > 3_600_000 }?.forEach { it.deleteRecursively() }
                    val dir = File(root, newId()).apply { mkdirs() }
                    captures.mapIndexed { i, c ->
                        val f = c.file.copyTo(File(dir, fileName(name, i, captures.size)))
                        FileProvider.getUriForFile(context, "com.kukkkuku.igrab.files", f)
                    }
                }
                val send = if (uris.size == 1) Intent(Intent.ACTION_SEND).putExtra(Intent.EXTRA_STREAM, uris[0])
                else Intent(Intent.ACTION_SEND_MULTIPLE).putParcelableArrayListExtra(Intent.EXTRA_STREAM, ArrayList<Uri>(uris))
                send.type = "image/jpeg"
                send.clipData = ClipData.newRawUri(name, uris[0]).apply { uris.drop(1).forEach { addItem(ClipData.Item(it)) } }
                send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                context.startActivity(Intent.createChooser(send, null))
            } catch (e: Exception) {
                Log.e("IGrab", "share", e)
                App.show("공유할 파일을 만들지 못했어요. 저장 공간을 확인해 주세요.")
            }
        }
    }

    /** 갤러리의 I-grab 앨범에 저장. 이 앱이 만든 사진만 넣으므로 권한을 묻지 않는다 */
    fun save(context: Context, captures: List<Capture>, name: String) {
        if (captures.isEmpty()) return
        scope.launch {
            val ok = withContext(Dispatchers.IO) {
                val made = mutableListOf<Uri>()
                val resolver = context.contentResolver
                try {
                    captures.forEachIndexed { i, c ->
                        val v = ContentValues().apply {
                            put(MediaStore.Images.Media.DISPLAY_NAME, fileName(name, i, captures.size))
                            put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg")
                            put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/I-grab")
                            put(MediaStore.Images.Media.IS_PENDING, 1)
                        }
                        val uri = checkNotNull(resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v))
                        made += uri
                        checkNotNull(resolver.openOutputStream(uri)).use { out -> c.file.inputStream().use { it.copyTo(out) } }
                        resolver.update(uri, ContentValues().apply { put(MediaStore.Images.Media.IS_PENDING, 0) }, null, null)
                    }
                    true
                } catch (e: Exception) {
                    Log.e("IGrab", "gallery", e)
                    made.forEach { runCatching { resolver.delete(it, null, null) } }
                    false
                }
            }
            App.show(if (ok) "갤러리에 ${captures.size}장 저장했어요" else "저장하지 못했어요. 저장 공간을 확인해 주세요.")
        }
    }

    private fun fileName(name: String, i: Int, total: Int): String {
        val base = name.replace(Regex("""[/\\:*?"<>|\n]"""), " ").trim().take(60).ifEmpty { "I-grab" }
        return if (total == 1) "$base.jpg" else "$base ${"%02d".format(i + 1)}.jpg"
    }
}
