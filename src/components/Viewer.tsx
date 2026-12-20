import { useEffect, useRef, useState } from 'react'
import { BookMarked, ChevronLeft, ChevronRight, ExternalLink, Pencil, Share, Trash2, X } from 'lucide-react'
import PopMenu from './PopMenu'
import { getBlob } from '../lib/db'
import { fmtDate } from '../lib/util'
import type { Capture, Folder } from '../lib/types'

/** 캡쳐 크게 보기: 좌우로 밀어 넘기기, 사이트 열기 · 고치기 · 공유 · 휴지통 */
export default function Viewer({
  items,
  index,
  setIndex,
  onClose,
  onEdit,
  onShare,
  onDelete,
  books = [],
  onMoveTo,
}: {
  items: Capture[]
  index: number
  setIndex: (i: number) => void
  onClose: () => void
  onEdit: (c: Capture) => void
  onShare: (c: Capture) => void
  onDelete: (c: Capture) => void
  /** 스크랩북 목록과 옮기기: 끌어 넣기를 몰라도 메뉴로 넣을 수 있게 */
  books?: Folder[]
  onMoveTo?: (c: Capture, bookId: string | null) => void
}) {
  const c = items[index]
  const [src, setSrc] = useState<string>(c?.thumb ?? '')
  const start = useRef<{ x: number; y: number } | null>(null)
  const [dx, setDx] = useState(0)

  useEffect(() => {
    if (!c) return
    setSrc(c.thumb)
    let url = ''
    let live = true
    void getBlob(c.id).then((b) => {
      if (!b || !live) return
      url = URL.createObjectURL(b)
      setSrc(url)
    })
    return () => {
      live = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [c])

  const prev = () => index > 0 && setIndex(index - 1)
  const next = () => index < items.length - 1 && setIndex(index + 1)
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowLeft') prev()
      if (e.key === 'ArrowRight') next()
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  })
  useEffect(() => {
    if (!c) onClose()
  }, [c, onClose])
  if (!c) return null

  const openUrl = c.pageUrl || c.siteUrl
  const act = 'flex flex-1 flex-col items-center gap-1 rounded-xl py-2 text-[11px] font-semibold text-white/85 active:bg-white/10'
  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-neutral-950 text-white" data-testid="viewer">
      <div className="flex items-center justify-between px-2" style={{ paddingTop: 'calc(var(--safe-top) + 6px)' }}>
        <button type="button" onClick={onClose} aria-label="닫기" className="rounded-full p-2.5 active:bg-white/10">
          <X size={24} />
        </button>
        <span className="text-sm tabular-nums text-white/60">
          {index + 1} / {items.length}
        </span>
        <span className="w-11" />
      </div>
      <div
        className="relative min-h-0 flex-1 touch-pan-y select-none overflow-hidden"
        onPointerDown={(e) => (start.current = { x: e.clientX, y: e.clientY })}
        onPointerMove={(e) => start.current && setDx(e.clientX - start.current.x)}
        onPointerUp={(e) => {
          const s = start.current
          start.current = null
          setDx(0)
          if (!s) return
          const ddx = e.clientX - s.x
          if (Math.abs(ddx) > 50 && Math.abs(ddx) > Math.abs(e.clientY - s.y)) (ddx < 0 ? next : prev)()
        }}
        onPointerCancel={() => {
          start.current = null
          setDx(0)
        }}
      >
        <div className="absolute inset-0 overflow-y-auto" style={{ transform: `translateX(${dx}px)`, transition: dx ? 'none' : 'transform 150ms' }}>
          <img src={src} alt={c.memo || c.siteName || '캡쳐'} draggable={false} className="mx-auto block max-w-full" style={{ minHeight: c.h / c.w > 2.2 ? undefined : '100%', objectFit: 'contain' }} />
        </div>
        {index > 0 && (
          <button type="button" onClick={prev} aria-label="이전" className="absolute left-1 top-1/2 hidden -translate-y-1/2 rounded-full bg-black/40 p-2 sm:block">
            <ChevronLeft />
          </button>
        )}
        {index < items.length - 1 && (
          <button type="button" onClick={next} aria-label="다음" className="absolute right-1 top-1/2 hidden -translate-y-1/2 rounded-full bg-black/40 p-2 sm:block">
            <ChevronRight />
          </button>
        )}
      </div>
      <div className="px-4 pt-3" style={{ paddingBottom: 'calc(var(--safe-bottom) + 8px)' }}>
        <p className="text-sm font-semibold">
          {c.siteName || '사이트 없음'} <span className="font-normal text-white/50">· {fmtDate(c.created)}</span>
        </p>
        {c.pageUrl && (
          <a href={c.pageUrl} target="_blank" rel="noopener noreferrer" className="mt-0.5 block truncate text-xs text-sky-300 underline underline-offset-2" data-testid="viewer-url">
            {c.pageUrl.replace(/^https?:\/\/(www\.)?/, '')}
          </a>
        )}
        {c.imageUrl && (
          <a href={c.imageUrl} target="_blank" rel="noopener noreferrer" className="block truncate text-[11px] text-white/45 underline underline-offset-2">
            그림 원본: {c.imageUrl.replace(/^https?:\/\/(www\.)?/, '')}
          </a>
        )}
        {c.memo && <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-sm text-white/80">{c.memo}</p>}
        {c.tags.length > 0 && <p className="mt-1 text-sm text-orange-300">{c.tags.map((t) => `#${t}`).join(' ')}</p>}
        <div className="mt-2 flex">
          {openUrl && (
            <a href={openUrl} target="_blank" rel="noopener noreferrer" className={act}>
              <ExternalLink size={20} /> {c.pageUrl ? '페이지 열기' : '사이트 열기'}
            </a>
          )}
          <button type="button" onClick={() => onEdit(c)} className={act} data-testid="viewer-edit">
            <Pencil size={20} /> 고치기
          </button>
          {onMoveTo && books.length > 0 && (
              <PopMenu
                wrap="flex flex-1"
                up
                dark
                label="스크랩북에 넣기"
                className={`${act} w-full`}
                testid="viewer-book"
                rows={[
                  { title: '스크랩북에 넣기' },
                  ...books.filter((b) => b.id !== c.folderId).map((b) => ({ label: b.name, onClick: () => onMoveTo(c, b.id) })),
                  ...(c.folderId ? ['sep' as const, { label: '스크랩북에서 빼기', onClick: () => onMoveTo(c, null) }] : []),
                ]}
              >
                <BookMarked size={20} /> 스크랩북
              </PopMenu>
          )}
          <button type="button" onClick={() => onShare(c)} className={act}>
            <Share size={20} /> 공유 · 저장
          </button>
          <button type="button" onClick={() => onDelete(c)} className={act} data-testid="viewer-delete">
            <Trash2 size={20} /> 지우기
          </button>
        </div>
      </div>
    </div>
  )
}
