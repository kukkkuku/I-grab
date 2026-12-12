import { useState } from 'react'
import { BookOpen, ChevronLeft, Globe, ImagePlus, LayoutGrid, MoreHorizontal } from 'lucide-react'
import BookCover, { NewBookCover } from './BookCover'
import FolderChar, { NewFolderChar } from './FolderChar'
import BookView from './BookView'
import CaptureGrid from './CaptureGrid'
import { useCardDrag } from '../lib/useCardDrag'
import type { Capture, Folder, Shelf } from '../lib/types'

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
  shelves,
  openShelf,
  setOpenShelf,
  onNewShelf,
  onShelfMenu,
  onMoveBook,
  captures,
  openFolder,
  setOpenFolder,
  onNewFolder,
  onFolderMenu,
  onOpen,
  onBook,
  onAddPhotos,
  onAddFromSites,
  onMove,
}: {
  folders: Folder[]
  shelves: Shelf[]
  openShelf: string | null
  setOpenShelf: (id: string | null) => void
  onNewShelf: () => void
  onShelfMenu: (s: Shelf) => void
  onMoveBook: (f: Folder, target: string) => void
  captures: Capture[]
  openFolder: string | null
  setOpenFolder: (id: string | null) => void
  onNewFolder: (shelfId?: string) => void
  onFolderMenu: (f: Folder) => void
  onOpen: (list: Capture[], i: number) => void
  onBook: (title: string, list: Capture[]) => void
  onAddPhotos: (bookId: string) => void
  onAddFromSites: (bookId: string) => void
  onMove: (c: Capture, target: string) => void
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
  const { drag, onPressStart } = useCardDrag<Capture>(onMove)
  const bookDrag = useCardDrag<Folder>(onMoveBook)
  const active = folders.find((f) => f.id === openFolder)

  if (active) {
    const items = inBook(active.id)
    const seg = (on: boolean) => `flex items-center gap-1 rounded-lg px-3 py-1.5 text-sm font-semibold ${on ? 'bg-white text-ink shadow-sm' : 'text-neutral-500'}`
    return (
      <div data-testid="folder-view">
        <button type="button" onClick={() => setOpenFolder(null)} className="mb-2 flex items-center rounded-lg py-1 pr-2 text-sm font-semibold text-clay" data-testid="folder-back">
          <ChevronLeft size={18} /> {shelves.find((x) => x.id === active.shelfId)?.name ?? '스크랩북'}
        </button>
        <div className="mb-3 flex items-center gap-2">
          <h1 className="min-w-0 flex-1 truncate text-2xl font-bold">{active.name}</h1>
          <span className="text-sm text-neutral-500">{items.length}장</span>
          <button type="button" onClick={() => onFolderMenu(active)} aria-label="스크랩북 고치기" className="rounded-full p-2 text-neutral-500 active:bg-neutral-200">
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
            아직 빈 스크랩북이에요. 위 버튼으로 캡쳐를 담아 보세요.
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
  const shelf = shelves.find((x) => x.id === openShelf)
  const booksHere = folders.filter((f) => (shelf ? f.shelfId === shelf.id : !f.shelfId || !shelves.some((x) => x.id === f.shelfId)))
  const ring = (on: boolean) => (on ? 'scale-105 ring-4 ring-clay' : '')
  const cover = (f: Folder) => (
    <button
      key={f.id}
      type="button"
      onClick={() => setOpenFolder(f.id)}
      onPointerDown={shelf ? undefined : (e) => bookDrag.onPressStart(f, e)}
      onContextMenu={(e) => e.preventDefault()}
      className={`min-w-0 select-none rounded-lg text-left transition-transform [-webkit-touch-callout:none] ${ring(drag?.over === f.id)} ${bookDrag.drag?.c.id === f.id ? 'opacity-30' : ''}`}
      data-drop={f.id}
      data-testid="folder-card"
    >
      <BookCover book={f} items={inBook(f.id)} />
    </button>
  )
  return (
    <div data-testid="drawer-tab">
      {shelf ? (
        <>
          <button type="button" onClick={() => setOpenShelf(null)} className="mb-2 flex items-center rounded-lg py-1 pr-2 text-sm font-semibold text-clay" data-testid="shelf-back">
            <ChevronLeft size={18} /> 전체
          </button>
          <div className="mb-4 flex items-center gap-3">
            <FolderChar id={shelf.id} count={booksHere.length} className="h-12 w-12 flex-none" />
            <h1 className="min-w-0 flex-1 truncate text-2xl font-bold">{shelf.name}</h1>
            <button type="button" onClick={() => onShelfMenu(shelf)} aria-label="폴더 고치기" className="rounded-full p-2 text-neutral-500 active:bg-neutral-200">
              <MoreHorizontal size={20} />
            </button>
          </div>
        </>
      ) : (
        <>
          <h2 className="mb-2 text-sm font-bold text-neutral-500">폴더</h2>
          <div className="mb-5 grid grid-cols-4 gap-x-2 gap-y-3 sm:grid-cols-5 md:grid-cols-6">
            {shelves.map((x) => (
              <button key={x.id} type="button" onClick={() => setOpenShelf(x.id)} className={`min-w-0 rounded-xl text-center transition-transform ${ring(bookDrag.drag?.over === 's:' + x.id)}`} data-drop={'s:' + x.id} data-testid="shelf-card">
                <FolderChar id={x.id} count={folders.filter((f) => f.shelfId === x.id).length} className="mx-auto block w-full max-w-[84px]" />
                <span className="mt-0.5 block truncate text-xs font-semibold">{x.name}</span>
              </button>
            ))}
            <button type="button" onClick={onNewShelf} className={`min-w-0 rounded-xl text-center transition-transform ${ring(bookDrag.drag?.over === 's:new')}`} data-drop="s:new" data-testid="shelf-new">
              <NewFolderChar className="mx-auto block w-full max-w-[84px]" />
              <span className="mt-0.5 block text-xs font-semibold text-neutral-500">새 폴더</span>
            </button>
          </div>
        </>
      )}
      <h2 className="mb-2 text-sm font-bold text-neutral-500">스크랩북{shelf ? '' : booksHere.length ? ' · 폴더 밖' : ''}</h2>
      <div className="mb-6 grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 md:grid-cols-5">
        {booksHere.map(cover)}
        <button type="button" onClick={() => onNewFolder(shelf?.id)} className={`min-w-0 rounded-lg text-left transition-transform ${ring(drag?.over === 'new')}`} data-drop="new" data-testid="folder-new">
          <NewBookCover />
        </button>
      </div>
      {!shelf && folders.length === 0 && <p className="-mt-3 mb-6 text-sm leading-relaxed text-neutral-500">「새 스크랩북」으로 주제별 스크랩북을 만들고 캡쳐를 담아 보세요. 스크랩북이 많아지면 「새 폴더」로 묶을 수 있어요. 카드는 꾹 눌러 표지 위로, 표지는 꾹 눌러 폴더 위로 끌어다 놓을 수 있어요.</p>}
      {!shelf && loose.length > 0 && (
        <>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-bold text-neutral-500">스크랩북에 넣지 않은 캡쳐 {loose.length}</h2>
            <BookBtn onClick={() => onBook('스크랩북에 넣지 않은 캡쳐', loose)} />
          </div>
          <CaptureGrid items={loose} onOpen={(i) => onOpen(loose, i)} onPressStart={onPressStart} hiddenId={drag?.c.id} />
        </>
      )}
      {drag && (
        <div className="pointer-events-none fixed z-50 w-28 -translate-x-1/2" style={{ left: drag.x, top: Math.max(8, drag.y - 150) }} data-testid="drag-ghost">
          <img src={drag.c.thumb} alt="" className="aspect-[3/4] w-full rotate-3 rounded-xl object-cover object-top shadow-2xl ring-2 ring-white" />
          <p className="mt-1.5 whitespace-nowrap rounded-full bg-ink px-2.5 py-1 text-center text-xs font-bold text-white">
            {drag.over === 'new' ? '새 스크랩북 만들어 넣기' : drag.over && !drag.over.startsWith('s:') ? `「${folders.find((f) => f.id === drag.over)?.name ?? ''}」에 넣기` : '스크랩북 위에 놓으세요'}
          </p>
        </div>
      )}
      {bookDrag.drag && (
        <div className="pointer-events-none fixed z-50 w-24 -translate-x-1/2" style={{ left: bookDrag.drag.x, top: Math.max(8, bookDrag.drag.y - 140) }} data-testid="drag-ghost-book">
          <div className="rotate-3">
            <BookCover book={bookDrag.drag.c} items={inBook(bookDrag.drag.c.id)} />
          </div>
          <p className="mt-1.5 whitespace-nowrap rounded-full bg-ink px-2.5 py-1 text-center text-xs font-bold text-white">
            {bookDrag.drag.over === 's:new' ? '새 폴더 만들어 넣기' : bookDrag.drag.over?.startsWith('s:') ? `「${shelves.find((x) => 's:' + x.id === bookDrag.drag!.over)?.name ?? ''}」 폴더에 넣기` : '폴더 위에 놓으세요'}
          </p>
        </div>
      )}
    </div>
  )
}
