import { useRef, useState } from 'react'
import { BookOpen, BookPlus, ChevronLeft, Combine, DownloadCloud, FolderInput, FolderPlus, Globe, ImagePlus, LayoutGrid, List, MoreHorizontal, Pencil, Plus, Trash2, UploadCloud } from 'lucide-react'
import PopMenu, { type MenuRow } from './PopMenu'
import BookCover, { NewBookCover, spineColor } from './BookCover'
import { fmtDate } from '../lib/util'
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
  onMerge,
  onMoveBookTo,
  onRemoveBook,
  onAddLoose,
  onAddSitesLoose,
  onBackup,
  onRestore,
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
  onMerge: (ids: string[]) => void
  /** 메뉴로 스크랩북을 폴더에 넣기(null이면 폴더 밖으로) */
  onMoveBookTo: (f: Folder, shelfId: string | null) => void
  onRemoveBook: (f: Folder) => void
  /** + 메뉴: 스크랩북을 정하지 않고 담기 */
  onAddLoose: () => void
  onAddSitesLoose: () => void
  onBackup: () => void
  onRestore: (f: File) => void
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
  const [shelfMode, setShelfModeState] = useState<'cover' | 'list'>(() => {
    try {
      return localStorage.getItem('dr-shelf-mode') === 'list' ? 'list' : 'cover'
    } catch {
      return 'cover'
    }
  })
  const setShelfMode = (m: 'cover' | 'list') => {
    setShelfModeState(m)
    try {
      localStorage.setItem('dr-shelf-mode', m)
    } catch {
      /* 기억 못 해도 괜찮다 */
    }
  }
  const [selecting, setSelecting] = useState(false)
  const [sel, setSel] = useState<string[]>([])
  const inBook = (id: string) => captures.filter((c) => c.folderId === id)
  const { drag, onPressStart } = useCardDrag<Capture>(onMove)
  const bookDrag = useCardDrag<Folder>(onMoveBook)
  const active = folders.find((f) => f.id === openFolder)
  const restoreFile = useRef<HTMLInputElement>(null)
  const bookRows = (f: Folder): MenuRow[] => [
    ...(shelves.length
      ? [
          { title: '폴더로 옮기기' },
          ...shelves.filter((x) => x.id !== f.shelfId).map((x) => ({ label: x.name, icon: <FolderInput size={17} />, onClick: () => onMoveBookTo(f, x.id) })),
          ...(f.shelfId && shelves.some((x) => x.id === f.shelfId) ? [{ label: '폴더 밖으로 빼기', onClick: () => onMoveBookTo(f, null) }] : []),
          'sep' as const,
        ]
      : []),
    { label: '이름 · 폴더 바꾸기', icon: <Pencil size={17} />, onClick: () => onFolderMenu(f), testid: 'book-edit' },
    { label: '스크랩북 지우기', icon: <Trash2 size={17} />, danger: true, onClick: () => onRemoveBook(f) },
  ]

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
          <PopMenu label="스크랩북 메뉴" rows={bookRows(active)} className="rounded-full p-2 text-neutral-500 active:bg-neutral-200" testid="book-menu">
            <MoreHorizontal size={20} />
          </PopMenu>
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
  // 합치기: 고른 스크랩북들
  const toggleSel = (id: string) => setSel((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]))
  const check = (f: Folder) =>
    selecting ? (
      <span className={`absolute right-1.5 top-1.5 z-10 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white text-xs font-bold shadow ${sel.includes(f.id) ? 'bg-clay text-white' : 'bg-black/30 text-transparent'}`} aria-hidden>
        {sel.includes(f.id) ? sel.indexOf(f.id) + 1 : ''}
      </span>
    ) : null
  const pressProps = (f: Folder) => ({
    onClick: () => (selecting ? toggleSel(f.id) : setOpenFolder(f.id)),
    onPointerDown: shelf || selecting || !shelves.length ? undefined : (e: React.PointerEvent) => bookDrag.onPressStart(f, e),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    'data-drop': f.id,
    'data-testid': 'folder-card',
  })
  const cover = (f: Folder) => (
    <div key={f.id} className="relative min-w-0">
      <button
        type="button"
        {...pressProps(f)}
        aria-pressed={selecting ? sel.includes(f.id) : undefined}
        className={`relative block w-full min-w-0 select-none rounded-lg text-left transition-transform [-webkit-touch-callout:none] ${ring(drag?.over === f.id)} ${bookDrag.drag?.c.id === f.id ? 'opacity-30' : ''}`}
      >
        {check(f)}
        <BookCover book={f} items={inBook(f.id)} />
      </button>
      {!selecting && (
        <div className="absolute right-0.5 top-0.5 z-10">
          <PopMenu label={`${f.name} 메뉴`} rows={bookRows(f)} className="flex h-9 w-9 items-center justify-center rounded-full text-white [filter:drop-shadow(0_1px_2px_rgba(0,0,0,0.6))] active:bg-black/20">
            <MoreHorizontal size={18} />
          </PopMenu>
        </div>
      )}
    </div>
  )
  // 리스트 카드(독서 아틀라스 서재와 같은 모양): 표지 썸네일 · 날짜와 사이트 · 제목 · 장 수
  const row = (f: Folder) => {
    const items = inBook(f.id)
    const sitesIn = [...new Set(items.map((c) => c.siteName).filter(Boolean))]
    return (
      <div key={f.id} className={`relative select-none overflow-hidden rounded-2xl border border-black/10 bg-paper transition-transform [-webkit-touch-callout:none] ${ring(drag?.over === f.id)} ${bookDrag.drag?.c.id === f.id ? 'opacity-30' : ''}`} style={{ borderLeft: `6px solid ${spineColor(f.id)}` }}>
        <button type="button" {...pressProps(f)} aria-label={f.name} aria-pressed={selecting ? sel.includes(f.id) : undefined} className="absolute inset-0 z-0 h-full w-full" />
        <div className="pointer-events-none relative z-[1] grid grid-cols-[62px_1fr_auto] items-center gap-3 p-2 pb-2.5">
          <div className="h-[84px] w-[62px] overflow-hidden rounded-md bg-neutral-200 shadow-[0_2px_6px_rgba(0,0,0,0.18)]">
            {items[0] && <img src={items[0].thumb} alt="" className="h-full w-full object-cover object-top" />}
          </div>
          <div className="min-w-0">
            <small className="block truncate text-xs text-neutral-500">
              {fmtDate(f.created)} 만듦{sitesIn.length ? ` · ${sitesIn.slice(0, 2).join(', ')}${sitesIn.length > 2 ? ` 외 ${sitesIn.length - 2}` : ''}` : ''}
            </small>
            <h3 className="my-0.5 line-clamp-2 break-words text-[15.5px] font-bold leading-snug">{f.name}</h3>
            <span className="inline-block rounded-lg bg-clay-soft px-2 py-0.5 text-[12.5px] font-extrabold text-clay-dark">캡쳐 {items.length}장</span>
          </div>
          {selecting ? (
            <span className={`mr-1 flex h-6 w-6 items-center justify-center rounded-full border-2 text-xs font-bold ${sel.includes(f.id) ? 'border-clay bg-clay text-white' : 'border-neutral-300'}`}>{sel.includes(f.id) ? sel.indexOf(f.id) + 1 : ''}</span>
          ) : (
            <div className="pointer-events-auto -mr-0.5 -mt-1 self-start">
              <PopMenu label={`${f.name} 메뉴`} rows={bookRows(f)} className="rounded-xl p-1.5 text-neutral-400 active:bg-neutral-200">
                <MoreHorizontal size={18} />
              </PopMenu>
            </div>
          )}
        </div>
      </div>
    )
  }
  const addRows: MenuRow[] = [
    { label: '사이트에서 담기', icon: <Globe size={17} />, onClick: onAddSitesLoose, testid: 'add-sites' },
    { label: '사진 · 붙여넣기', icon: <ImagePlus size={17} />, onClick: onAddLoose, testid: 'add-photos' },
    'sep',
    { label: '새 스크랩북', icon: <BookPlus size={17} />, onClick: () => onNewFolder(shelf?.id), testid: 'add-book' },
    ...(shelf ? [] : [{ label: '새 폴더', icon: <FolderPlus size={17} />, onClick: onNewShelf, testid: 'add-shelf' }]),
  ]
  const moreRows: MenuRow[] = [
    ...(shelf ? [{ label: '폴더 고치기', icon: <Pencil size={17} />, onClick: () => onShelfMenu(shelf) }] : []),
    ...(booksHere.length > 1 ? [{ label: '스크랩북 합치기', icon: <Combine size={17} />, onClick: () => { setSelecting(true); setSel([]) }, testid: 'merge-start' }] : []),
    ...(shelf
      ? []
      : [
          'sep' as const,
          { label: '백업 파일 만들기', icon: <UploadCloud size={17} />, onClick: onBackup, testid: 'backup-make' },
          { label: '백업 가져오기', icon: <DownloadCloud size={17} />, onClick: () => restoreFile.current?.click(), testid: 'backup-restore' },
        ]),
  ]
  const segBtn = (on: boolean) => `flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${on ? 'bg-white text-ink shadow-sm' : 'text-neutral-500'}`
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
            <PopMenu label="더 보기" rows={moreRows} className="rounded-full p-2 text-neutral-500 active:bg-neutral-200" testid="drawer-more">
              <MoreHorizontal size={20} />
            </PopMenu>
          </div>
        </>
      ) : (
        <>
          <div className="mb-3 flex items-center gap-1">
            <h1 className="min-w-0 flex-1 truncate text-2xl font-bold">스크랩북</h1>
            <PopMenu label="담기 · 새로 만들기" rows={addRows} className="rounded-full p-2 text-neutral-600 active:bg-neutral-200" testid="drawer-add">
              <Plus size={22} />
            </PopMenu>
            <PopMenu label="더 보기" rows={moreRows} className="rounded-full p-2 text-neutral-500 active:bg-neutral-200" testid="drawer-more">
              <MoreHorizontal size={20} />
            </PopMenu>
            <input
              ref={restoreFile}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) onRestore(f)
              }}
            />
          </div>
          {shelves.length > 0 && (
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
        </>
      )}
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-neutral-500">{shelf ? '스크랩북' : shelves.length ? '스크랩북 · 폴더 밖' : '내 스크랩북'}</h2>
        <div className="flex items-center gap-1.5">
          <div className="flex rounded-lg bg-neutral-200/70 p-0.5" role="tablist" aria-label="스크랩북 보기">
            <button type="button" role="tab" aria-selected={shelfMode === 'cover'} onClick={() => setShelfMode('cover')} className={segBtn(shelfMode === 'cover')} data-testid="shelf-cover">
              <LayoutGrid size={14} /> 표지
            </button>
            <button type="button" role="tab" aria-selected={shelfMode === 'list'} onClick={() => setShelfMode('list')} className={segBtn(shelfMode === 'list')} data-testid="shelf-list">
              <List size={14} /> 리스트
            </button>
          </div>
        </div>
      </div>
      {selecting && (
        <p className="mb-2 rounded-xl bg-clay-soft px-3 py-2 text-xs leading-relaxed text-ink/80">합칠 스크랩북을 순서대로 고르세요. 처음 고른 스크랩북으로 나머지 캡쳐가 모여요.</p>
      )}
      {shelfMode === 'cover' ? (
        <div className="mb-6 grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 md:grid-cols-5">
          {booksHere.map(cover)}
          {!selecting && (
            <button type="button" onClick={() => onNewFolder(shelf?.id)} className={`min-w-0 rounded-lg text-left transition-transform ${ring(drag?.over === 'new')}`} data-drop="new" data-testid="folder-new">
              <NewBookCover />
            </button>
          )}
        </div>
      ) : (
        <div className="mb-6 grid gap-2 sm:grid-cols-2">
          {booksHere.map(row)}
          {!selecting && (
            <button type="button" onClick={() => onNewFolder(shelf?.id)} className={`flex items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-neutral-300 py-4 text-sm font-semibold text-neutral-500 ${ring(drag?.over === 'new')}`} data-drop="new" data-testid="folder-new">
              + 새 스크랩북
            </button>
          )}
        </div>
      )}
      {selecting && (
        <div className="fixed inset-x-0 bottom-0 z-30 mx-auto flex max-w-xl items-center gap-2 border-t border-black/5 bg-paper px-4 pt-3" style={{ paddingBottom: 'calc(var(--safe-bottom) + 12px)' }}>
          <button type="button" onClick={() => setSelecting(false)} className="rounded-xl px-4 py-3 text-sm font-semibold text-neutral-600">취소</button>
          <button
            type="button"
            disabled={sel.length < 2}
            onClick={() => {
              onMerge(sel)
              setSelecting(false)
            }}
            className="flex-1 rounded-xl bg-ink py-3 text-[15px] font-bold text-white disabled:opacity-40"
            data-testid="merge-do"
          >
            {sel.length < 2 ? '두 권 이상 고르세요' : `${sel.length}권을 1권으로 합치기`}
          </button>
        </div>
      )}
      {!shelf && folders.length === 0 && <p className="-mt-3 mb-6 text-sm leading-relaxed text-neutral-500">「새 스크랩북」으로 주제별 스크랩북을 만들고 캡쳐를 담아 보세요. 스크랩북이 많아지면 위 ＋ 메뉴의 「새 폴더」로 묶을 수 있어요. 카드는 꾹 눌러 표지 위로, 표지는 꾹 눌러 폴더 위로 끌어다 놓을 수 있어요.</p>}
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
