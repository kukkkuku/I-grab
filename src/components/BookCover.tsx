import { badgeColor } from '../lib/sites'
import type { Capture, Folder } from '../lib/types'

const SPINE = ['#c4532f', '#2f4f6f', '#4f6b3a', '#7a4a6b', '#9a7b2f', '#3f5a5a', '#6b4a3a', '#2d2d2d']
export function spineColor(id: string) {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
  return SPINE[h % SPINE.length]
}

/** 책 표지: 왼쪽 책등 + 맨 앞 캡쳐 사진 + 제목. 비어 있으면 색 표지 */
export default function BookCover({ book, items, className = '' }: { book: Folder; items: Capture[]; className?: string }) {
  const sp = spineColor(book.id)
  const cover = items[0]
  return (
    <div className={`relative aspect-[3/4] w-full overflow-hidden rounded-r-lg rounded-l-sm shadow-[2px_4px_12px_rgba(0,0,0,0.18)] ${className}`} style={{ background: cover ? '#fff' : badgeColor(book.name) }}>
      {cover && <img src={cover.thumb} alt="" className="absolute inset-0 h-full w-full object-cover object-top" />}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent px-3 pb-2.5 pt-8">
        <p className="line-clamp-2 text-[15px] font-bold leading-tight text-white">{book.name}</p>
        <p className="text-[11px] text-white/75">{items.length}장</p>
      </div>
      {/* 책등 */}
      <div className="absolute inset-y-0 left-0 w-2.5" style={{ background: sp }} />
      <div className="absolute inset-y-0 left-2.5 w-1.5 bg-gradient-to-r from-black/25 to-transparent" />
    </div>
  )
}

/** 「새 책」 */
export function NewBookCover() {
  return (
    <div className="flex aspect-[3/4] w-full flex-col items-center justify-center rounded-r-lg rounded-l-sm border-2 border-dashed border-neutral-300 text-neutral-400">
      <span className="text-4xl leading-none">+</span>
      <span className="mt-1 text-sm font-semibold">새 스크랩북</span>
    </div>
  )
}
