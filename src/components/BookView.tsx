import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { getBlob } from '../lib/db'
import { fmtDate } from '../lib/util'
import type { Capture } from '../lib/types'

/** 한 쪽: 원본 그림을 불러와 종이 위에 놓는다 */
function Page({ c, n, total }: { c: Capture; n: number; total: number }) {
  const [src, setSrc] = useState(c.thumb)
  useEffect(() => {
    let url = ''
    let live = true
    setSrc(c.thumb)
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
  return (
    <div className="flex h-full flex-col bg-[#fbf8f2] px-4 pb-3 pt-4">
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <img src={src} alt={c.memo || c.siteName || '캡쳐'} draggable={false} className="max-h-full max-w-full rounded-md object-contain shadow-[0_2px_10px_rgba(0,0,0,0.12)]" />
      </div>
      <div className="mt-3 flex items-end justify-between gap-3 text-ink">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold">{c.siteName || '사이트 없음'}</p>
          {c.memo && <p className="line-clamp-2 text-xs text-neutral-600">{c.memo}</p>}
          {c.tags.length > 0 && <p className="truncate text-xs text-clay">{c.tags.map((t) => `#${t}`).join(' ')}</p>}
          {c.pageUrl && <p className="truncate text-[11px] text-neutral-400">{c.pageUrl.replace(/^https?:\/\/(www\.)?/, '')}</p>}
        </div>
        <p className="flex-none text-xs tabular-nums text-neutral-400">
          {n} / {total} · {fmtDate(c.created)}
        </p>
      </div>
    </div>
  )
}

/** 표지 */
function Cover({ title, items }: { title: string; items: Capture[] }) {
  return (
    <div className="flex h-full flex-col justify-between bg-ink p-7 text-white">
      <div className="grid grid-cols-2 gap-2 opacity-90">
        {items.slice(0, 4).map((c) => (
          <img key={c.id} src={c.thumb} alt="" className="aspect-[3/4] w-full rounded-md object-cover object-top" />
        ))}
      </div>
      <div>
        <p className="text-sm font-semibold text-orange-300">I-grab 레퍼런스</p>
        <h2 className="mt-1 text-4xl font-bold leading-tight">{title}</h2>
        <p className="mt-2 text-sm text-white/60">
          {items.length}장 · {fmtDate(items[items.length - 1]?.created ?? Date.now())} ~ {fmtDate(items[0]?.created ?? Date.now())}
        </p>
      </div>
    </div>
  )
}

const FLIP_MS = 520

/** 모은 캡쳐를 책처럼 넘겨 보기: 밀거나 화면 양쪽을 누르면 종이가 넘어간다 */
export default function BookView({ title, items, onClose, inline }: { title: string; items: Capture[]; onClose?: () => void; inline?: boolean }) {
  // 0 = 표지, 1.. = 캡쳐
  const total = items.length + 1
  const [at, setAt] = useState(0)
  const [flip, setFlip] = useState<null | 'next' | 'prev'>(null)
  const start = useRef<{ x: number; y: number } | null>(null)

  const render = (i: number) => (i === 0 ? <Cover title={title} items={items} /> : <Page c={items[i - 1]} n={i} total={items.length} />)
  const go = (dir: 'next' | 'prev') => {
    if (flip) return
    if (dir === 'next' && at >= total - 1) return
    if (dir === 'prev' && at <= 0) return
    setFlip(dir)
    window.setTimeout(() => {
      setAt((a) => (dir === 'next' ? a + 1 : a - 1))
      setFlip(null)
    }, FLIP_MS)
  }
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onClose) onClose()
      if (e.key === 'ArrowRight') go('next')
      if (e.key === 'ArrowLeft') go('prev')
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  })

  // 바닥 쪽(넘어가는 동안 드러나는 쪽)과 넘어가는 종이
  const under = flip === 'next' ? at + 1 : at
  const leaf = flip === 'prev' ? at - 1 : at
  return (
    <div className={inline ? 'flex h-[72dvh] min-h-[420px] flex-col rounded-3xl bg-[#2b2826]' : 'fixed inset-0 z-40 flex flex-col bg-[#2b2826]'} data-testid="book-view">
      {!inline && <div className="flex items-center justify-between px-2 text-white" style={{ paddingTop: 'calc(var(--safe-top) + 6px)' }}>
        <button type="button" onClick={onClose} aria-label="닫기" className="rounded-full p-2.5 active:bg-white/10">
          <X size={24} />
        </button>
        <p className="min-w-0 truncate text-sm font-semibold">{title}</p>
        <p className="w-11 text-right text-xs tabular-nums text-white/60" data-testid="book-page">
          {at === 0 ? '표지' : `${at}/${items.length}`}
        </p>
      </div>}
      <div
        className="relative mx-auto my-3 min-h-0 w-full max-w-[560px] flex-1 select-none px-4 touch-pan-y"
        style={{ perspective: '1800px' }}
        onPointerDown={(e) => (start.current = { x: e.clientX, y: e.clientY })}
        onPointerUp={(e) => {
          const s = start.current
          start.current = null
          if (!s) return
          const dx = e.clientX - s.x
          if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(e.clientY - s.y)) go(dx < 0 ? 'next' : 'prev')
          else if (Math.abs(dx) < 8) {
            const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
            go(e.clientX - r.left > r.width / 2 ? 'next' : 'prev')
          }
        }}
      >
        <div className="relative h-full w-full">
          {/* 아래에 깔린 쪽 */}
          <div className="absolute inset-0 overflow-hidden rounded-r-xl rounded-l-sm shadow-2xl">{render(under)}</div>
          {/* 책등 그림자 */}
          <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-6 bg-gradient-to-r from-black/25 to-transparent" />
          {/* 넘어가는 종이: 앞으로 넘길 땐 0 → -180도, 뒤로 넘길 땐 -180 → 0도 */}
          {flip && (
            <div
              key={`${flip}-${at}`}
              className="absolute inset-0 z-20 origin-left overflow-hidden rounded-r-xl rounded-l-sm shadow-2xl"
              style={{ backfaceVisibility: 'hidden', animation: `${flip === 'next' ? 'leaf-next' : 'leaf-prev'} ${FLIP_MS}ms cubic-bezier(.4,.1,.25,1) forwards` }}
            >
              {render(leaf)}
              <div className="pointer-events-none absolute inset-0" style={{ animation: `${flip === 'next' ? 'leaf-shade' : 'leaf-shade-r'} ${FLIP_MS}ms forwards` }} />
            </div>
          )}
        </div>
      </div>
      <div className="flex items-center justify-center gap-6 pb-3 text-white" style={{ paddingBottom: inline ? 12 : 'calc(var(--safe-bottom) + 12px)' }}>
        {inline && <span className="w-12 flex-none text-center text-xs tabular-nums text-white/60" data-testid="book-page">{at === 0 ? '표지' : `${at}/${items.length}`}</span>}
        <button type="button" onClick={() => go('prev')} disabled={at === 0} aria-label="앞 쪽" className="rounded-full bg-white/10 p-3 disabled:opacity-30" data-testid="book-prev">
          <ChevronLeft />
        </button>
        <input
          type="range"
          min={0}
          max={total - 1}
          value={at}
          onChange={(e) => setAt(Number(e.target.value))}
          aria-label="쪽 이동"
          className="w-40 accent-orange-400"
        />
        <button type="button" onClick={() => go('next')} disabled={at >= total - 1} aria-label="다음 쪽" className="rounded-full bg-white/10 p-3 disabled:opacity-30" data-testid="book-next">
          <ChevronRight />
        </button>
      </div>
    </div>
  )
}
