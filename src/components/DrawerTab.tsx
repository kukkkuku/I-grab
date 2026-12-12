import { useState } from 'react'
import { BookOpen, ChevronLeft, Globe, ImagePlus, LayoutGrid, MoreHorizontal } from 'lucide-react'
import BookCover, { NewBookCover } from './BookCover'
import BookView from './BookView'
import CaptureGrid from './CaptureGrid'
import type { Capture, Folder } from '../lib/types'

export function BookBtn({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex flex-none items-center gap-1 rounded-full bg-ink px-3 py-1.5 text-xs font-bold text-white" data-testid="book-open">
      <BookOpen size={15} /> 넘겨보기
    </button>
  )
}

type ViewMode = 'flip' | 'cards'
const MODE_KEY = 'dr-book-mode'
const readMode = (): ViewMode => {
  try {
    return localStorage.getItem(MODE_KEY) === 'cards' ? 'cards' : 'flip'
  } catch {
    return 'flip'
  }
}

/** 서랍 = 책장: 책(캡쳐 모음)을 먼저 만들고 캡쳐를 담는다. 책을 누르면 넘겨보기 / 카드 보기 */
export default function DrawerTab({
  folders,
  captures,
  openFolder,
  setOpenFolder,
  onNewFolder,
  onFolderMenu,
  onOpen,
  onBook,
  onAddPhotos,
  onAddFromSites,
}: {
  folders: Folder[]
  captures: Capture[]
  openFolder: string | null
  setOpenFolder: (id: string | null) => void
  onNewFolder: () => void
  onFolderMenu: (f: Folder) => void
  onOpen: (list: Capture[], i: number) => void
  onBook: (title: string, list: Capture[]) => void
  onAddPhotos: (bookId: string) => void
  onAddFromSites: (bookId: string) => void
}) {
  const [mode, setModeState] = useState<ViewMode>(readMode)
  const setMode = (m: ViewMode) => {
    setModeState(m)
    try {
      localStorage.setItem(MODE_KEY, m)
    } catch {
      /* 기억 못 해도 괜찮다 */
    }
  }
  const inBook = (id: string) => captures.filter((c) => c.folderId === id)
  const active = folders.find((f) => f.id === openFolder)

  if (active) {
    const items = inBook(active.id)
    const seg = (on: boolean) => `flex items-center gap-1 rounded-lg px-3 py-1.5 text-sm font-semibold ${on ? 'bg-white text-ink shadow-sm' : 'text-neutral-500'}`
    return (
      <div data-testid="folder-view">
        <button type="button" onClick={() => setOpenFolder(null)} className="mb-2 flex items-center rounded-lg py-1 pr-2 text-sm font-semibold text-clay" data-testid="folder-back">
          <ChevronLeft size={18} /> 책장
        </button>
        <div className="mb-3 flex items-center gap-2">
          <h1 className="min-w-0 flex-1 truncate text-2xl font-bold">{active.name}</h1>
          <span className="text-sm text-neutral-500">{items.length}장</span>
          <button type="button" onClick={() => onFolderMenu(active)} aria-label="책 고치기" className="rounded-full p-2 text-neutral-500 active:bg-neutral-200">
            <MoreHorizontal size={20} />
          </button>
        </div>
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex rounded-xl bg-neutral-200/70 p-1" role="tablist">
            <button type="button" role="tab" aria-selected={mode === 'flip'} onClick={() => setMode('flip')} className={seg(mode === 'flip')} data-testid="mode-flip">
              <BookOpen size={16} /> 넘겨보기
            </button>
            <button type="button" role="tab" aria-selected={mode === 'cards'} onClick={() => setMode('cards')} className={seg(mode === 'cards')} data-testid="mode-cards">
              <LayoutGrid size={16} /> 카드
            </button>
          </div>
        </div>
        <div className="mb-4 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => onAddFromSites(active.id)} className="flex items-center justify-center gap-1.5 rounded-xl bg-ink py-2.5 text-sm font-bold text-white" data-testid="book-add-sites">
            <Globe size={17} /> 사이트에서 담기
          </button>
          <button type="button" onClick={() => onAddPhotos(active.id)} className="flex items-center justify-center gap-1.5 rounded-xl border border-neutral-300 bg-white py-2.5 text-sm font-semibold" data-testid="book-add-photos">
            <ImagePlus size={17} /> 사진 · 붙여넣기
          </button>
        </div>
        {items.length === 0 ? (
          <div className="py-10 text-center text-sm leading-relaxed text-neutral-500">
            <div className="mx-auto mb-3 w-28">
              <BookCover book={active} items={[]} />
            </div>
            아직 빈 책이에요. 위 버튼으로 캡쳐를 담아 보세요.
          </div>
        ) : mode === 'flip' ? (
          <BookView key={active.id + items.length} inline title={active.name} items={items} />
        ) : (
          <CaptureGrid items={items} onOpen={(i) => onOpen(items, i)} />
        )}
      </div>
    )
  }

  const loose = captures.filter((c) => !c.folderId || !folders.some((f) => f.id === c.folderId))
  return (
    <div data-testid="drawer-tab">
      <div className="mb-6 grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 md:grid-cols-5">
        <button type="button" onClick={onNewFolder} className="min-w-0 text-left" data-testid="folder-new">
          <NewBookCover />
        </button>
        {folders.map((f) => (
          <button key={f.id} type="button" onClick={() => setOpenFolder(f.id)} className="min-w-0 text-left" data-testid="folder-card">
            <BookCover book={f} items={inBook(f.id)} />
          </button>
        ))}
      </div>
      {folders.length === 0 && <p className="-mt-3 mb-6 text-sm leading-relaxed text-neutral-500">「새 책」으로 주제별 책을 만들고, 그 책에 캡쳐를 담아 보세요. 예: 대시보드, 온보딩, 패션</p>}
      {loose.length > 0 && (
        <>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-bold text-neutral-500">책에 넣지 않은 캡쳐 {loose.length}</h2>
            <BookBtn onClick={() => onBook('책에 넣지 않은 캡쳐', loose)} />
          </div>
          <CaptureGrid items={loose} onOpen={(i) => onOpen(loose, i)} />
        </>
      )}
    </div>
  )
}
