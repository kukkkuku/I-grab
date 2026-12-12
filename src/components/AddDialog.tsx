import { useEffect, useMemo, useRef, useState } from 'react'
import { ClipboardPaste, ImagePlus, X } from 'lucide-react'
import Sheet from './Sheet'
import CaptureFields, { type FieldValues } from './CaptureFields'
import { clipboardReadSupported, fromPasteEvent, readClipboard } from '../lib/clipboard'
import { makeThumb, prepareImage } from '../lib/images'
import { addCapture } from '../lib/db'
import { normalizeUrl } from '../lib/sites'
import { NEW_BOOK, dateBookName, uid, uniqueName } from '../lib/util'
import type { Folder, Site } from '../lib/types'

/** 캡쳐 넣기: 붙여넣기 · 사진 고르기로 여러 장을 모은 뒤 사이트 · 폴더 · 태그를 정해 한 번에 저장 */
export default function AddDialog({
  initial,
  pageUrls,
  imageUrls,
  siteId,
  folderId,
  sites,
  folders,
  allTags,
  onClose,
  onSaved,
  onNewFolder,
}: {
  initial: Blob[]
  /** 앱 안 브라우저에서 찍은 것: 그림마다 찍은 페이지 주소 */
  pageUrls?: string[]
  imageUrls?: (string | undefined)[]
  siteId?: string
  folderId?: string
  sites: Site[]
  folders: Folder[]
  allTags: string[]
  onClose: () => void
  onSaved: (n: number, newBook?: Folder) => void
  onNewFolder?: (name: string) => Promise<Folder>
}) {
  const [items, setItems] = useState<{ b: Blob; u?: string; img?: string }[]>(initial.map((b, i) => ({ b, u: pageUrls?.[i], img: imageUrls?.[i] })))
  const imgs = items.map((x) => x.b)
  const firstUrl = pageUrls?.[0] ?? ''
  const [v, setV] = useState<FieldValues>({ siteId: siteId ?? '', folderId: folderId ?? NEW_BOOK, tags: [], memo: '', pageUrl: firstUrl })
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [showPasteBox, setShowPasteBox] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const urls = useMemo(() => items.map((x) => URL.createObjectURL(x.b)), [items])
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls])

  const addImages = (bs: Blob[]) => {
    const ok = bs.filter((b) => b.type.startsWith('image/'))
    if (ok.length) setItems((x) => [...x, ...ok.map((b) => ({ b }))])
    return ok.length
  }

  // 이 창이 열린 동안 붙여넣기(⌘V · 길게 눌러 붙여넣기)는 여기로
  useEffect(() => {
    const on = (e: ClipboardEvent) => {
      const c = fromPasteEvent(e)
      if (c.images.length) {
        e.preventDefault()
        addImages(c.images)
        setMsg('')
        setShowPasteBox(false)
      } else if (c.text && !(e.target as HTMLElement)?.closest?.('input,textarea')) {
        // 글만 붙여넣었으면 주소일 때 페이지 주소로
        const u = normalizeUrl(c.text)
        if (u) setV((x) => ({ ...x, pageUrl: u }))
      }
    }
    document.addEventListener('paste', on, true)
    return () => document.removeEventListener('paste', on, true)
  }, [])

  const paste = async () => {
    setMsg('')
    if (!clipboardReadSupported()) return setShowPasteBox(true)
    try {
      const c = await readClipboard()
      if (!addImages(c.images)) {
        const u = c.text ? normalizeUrl(c.text) : null
        if (u) setV((x) => ({ ...x, pageUrl: u }))
        setMsg(u ? '주소를 페이지 주소 칸에 넣었어요. 캡쳐 그림은 복사돼 있지 않아요.' : '복사한 그림이 없어요. 캡쳐 미리보기에서 「복사」 후 다시 눌러 주세요.')
      }
    } catch {
      setShowPasteBox(true)
    }
  }

  const save = async () => {
    if (!imgs.length || busy) return
    setBusy(true)
    setMsg('')
    const site = sites.find((s) => s.id === v.siteId)
    const base = Date.now()
    try {
      // 스크랩북을 고르지 않았으면 사이트 이름으로 새로 만든다
      let bookId = v.folderId || undefined
      let made: Folder | undefined
      if (bookId === NEW_BOOK) {
        if (!onNewFolder) bookId = undefined
        else {
          made = await onNewFolder(uniqueName(site?.name ?? dateBookName(), folders.map((f) => f.name)))
          bookId = made.id
        }
      }
      for (let i = 0; i < imgs.length; i++) {
        const p = await prepareImage(imgs[i], 3600)
        const thumb = await makeThumb(p.blob, 480)
        await addCapture(
          {
            id: uid(),
            siteId: site?.id,
            siteName: site?.name,
            siteUrl: site?.url,
            // 주소 칸을 고치지 않았으면 그림마다 찍은 페이지 주소를
            pageUrl: (v.pageUrl === firstUrl && items[i].u ? items[i].u : normalizeUrl(v.pageUrl)) ?? undefined,
            imageUrl: items[i].img,
            folderId: bookId,
            tags: v.tags,
            memo: v.memo.trim(),
            w: p.w,
            h: p.h,
            thumb,
            // 여러 장이면 고른 순서대로 보이게(최근 것이 앞)
            created: base - i,
          },
          p.blob,
        )
      }
      onSaved(imgs.length, made)
    } catch (e) {
      setMsg((e as Error).message || '저장하지 못했어요.')
      setBusy(false)
    }
  }

  const btn = 'flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-neutral-300 bg-white py-2.5 text-sm font-semibold'
  return (
    <Sheet
      title="캡쳐 넣기"
      onClose={onClose}
      foot={
        <button type="button" disabled={!imgs.length || busy} onClick={save} className="w-full rounded-xl bg-ink py-3 text-[15px] font-bold text-white disabled:opacity-40" data-testid="add-save">
          {busy ? '저장하는 중…' : imgs.length ? `${imgs.length}장 저장` : '캡쳐를 먼저 넣어 주세요'}
        </button>
      }
    >
      {imgs.length > 0 ? (
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" data-testid="add-images">
          {urls.map((u, i) => (
            <div key={u} className="relative flex-none">
              <img src={u} alt={`캡쳐 ${i + 1}`} className="h-36 rounded-xl object-cover ring-1 ring-black/10" />
              <button type="button" onClick={() => setItems((x) => x.filter((_, j) => j !== i))} aria-label={`${i + 1}번째 빼기`} className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white">
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p className="rounded-2xl bg-clay-soft px-4 py-3 text-sm leading-relaxed text-ink/80">
          아이폰에서 캡쳐한 뒤 왼쪽 아래 미리보기를 눌러 <b>공유 → 복사</b>하고 「붙여넣기」를 누르세요. 사진 앱에 저장한 캡쳐는 「사진 고르기」로 여러 장을 한 번에 넣을 수 있어요.
        </p>
      )}
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={paste} className={btn} data-testid="add-paste">
          <ClipboardPaste size={18} /> 붙여넣기
        </button>
        <button type="button" onClick={() => file.current?.click()} className={btn} data-testid="add-pick">
          <ImagePlus size={18} /> 사진 고르기
        </button>
        <input
          ref={file}
          type="file"
          accept="image/*"
          multiple
          hidden
          data-testid="add-file"
          onChange={(e) => {
            addImages(Array.from(e.target.files ?? []))
            e.target.value = ''
          }}
        />
      </div>
      {showPasteBox && (
        <div
          contentEditable
          suppressContentEditableWarning
          className="mt-2 rounded-xl border-2 border-dashed border-clay/50 bg-white px-3 py-4 text-center text-sm text-neutral-500"
          onInput={(e) => ((e.target as HTMLElement).innerHTML = '')}
        >
          여기를 길게 눌러 「붙여넣기」
        </div>
      )}
      {msg && (
        <p className="mt-2 text-sm text-red-700" role="alert">
          {msg}
        </p>
      )}
      <CaptureFields v={v} set={setV} sites={sites} folders={folders} allTags={allTags} onNewFolder={onNewFolder} />
    </Sheet>
  )
}
