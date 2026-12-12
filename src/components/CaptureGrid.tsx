import type { Capture } from '../lib/types'

/** 캡쳐 모음(높이가 다른 그림을 단으로 쌓기) */
export default function CaptureGrid({ items, onOpen, showSite = true }: { items: Capture[]; onOpen: (i: number) => void; showSite?: boolean }) {
  return (
    <div className="masonry" data-testid="capture-grid">
      {items.map((c, i) => (
        <button key={c.id} type="button" onClick={() => onOpen(i)} className="block w-full overflow-hidden rounded-2xl bg-white text-left shadow-sm ring-1 ring-black/5" data-testid="capture-thumb">
          <img src={c.thumb} alt={c.memo || c.siteName || '캡쳐'} className="block w-full" style={{ aspectRatio: `${c.w} / ${c.h}` }} />
          {(showSite && c.siteName) || c.tags.length ? (
            <div className="px-2.5 py-1.5">
              {showSite && c.siteName && <p className="truncate text-[11px] font-semibold text-neutral-500">{c.siteName}</p>}
              {c.tags.length > 0 && <p className="truncate text-[11px] text-clay">{c.tags.map((t) => `#${t}`).join(' ')}</p>}
            </div>
          ) : null}
        </button>
      ))}
    </div>
  )
}
