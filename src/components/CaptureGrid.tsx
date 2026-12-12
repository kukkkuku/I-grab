import type { Capture } from '../lib/types'

/** 캡쳐 모음: 같은 크기 카드(3:4)로 썸네일을 늘어놓는다 */
export default function CaptureGrid({ items, onOpen, showSite = true, onPressStart, hiddenId }: { items: Capture[]; onOpen: (i: number) => void; showSite?: boolean; onPressStart?: (c: Capture, e: React.PointerEvent) => void; hiddenId?: string }) {
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4" data-testid="capture-grid">
      {items.map((c, i) => (
        <button
          key={c.id}
          type="button"
          onClick={() => onOpen(i)}
          onPointerDown={onPressStart ? (e) => onPressStart(c, e) : undefined}
          onContextMenu={onPressStart ? (e) => e.preventDefault() : undefined}
          className={`block min-w-0 select-none overflow-hidden rounded-2xl bg-white text-left shadow-sm ring-1 ring-black/5 [-webkit-touch-callout:none] ${hiddenId === c.id ? 'opacity-30' : ''}`}
          data-testid="capture-thumb"
        >
          <div className="aspect-[3/4] w-full overflow-hidden bg-neutral-100">
            <img src={c.thumb} alt={c.memo || c.siteName || '캡쳐'} className="pointer-events-none h-full w-full object-cover object-top" loading="lazy" draggable={false} />
          </div>
          <div className="min-h-[2.6rem] px-2.5 py-1.5">
            {showSite && <p className="truncate text-[11px] font-semibold text-neutral-500">{c.siteName || '사이트 없음'}</p>}
            {c.tags.length > 0 ? <p className="truncate text-[11px] text-clay">{c.tags.map((t) => `#${t}`).join(' ')}</p> : c.memo ? <p className="truncate text-[11px] text-neutral-400">{c.memo}</p> : null}
          </div>
        </button>
      ))}
    </div>
  )
}
