import { BookOpen, ChevronLeft, MoreHorizontal } from 'lucide-react'
import FolderChar, { NewFolderChar } from './FolderChar'
import CaptureGrid from './CaptureGrid'
import type { Capture, Folder } from '../lib/types'

export function BookBtn({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex flex-none items-center gap-1 rounded-full bg-ink px-3 py-1.5 text-xs font-bold text-white" data-testid="book-open">
      <BookOpen size={15} /> 책으로 보기
    </button>
  )
}

/** 서랍: 폴더 캐릭터(eReader 서재와 같은 모양) + 폴더에 넣지 않은 캡쳐 */
export default function DrawerTab({
  folders,
  captures,
  openFolder,
  setOpenFolder,
  onNewFolder,
  onFolderMenu,
  onOpen,
  onBook,
}: {
  folders: Folder[]
  captures: Capture[]
  openFolder: string | null
  setOpenFolder: (id: string | null) => void
  onNewFolder: () => void
  onFolderMenu: (f: Folder) => void
  onOpen: (list: Capture[], i: number) => void
  onBook: (title: string, list: Capture[]) => void
}) {
  const inFolder = (id: string) => captures.filter((c) => c.folderId === id)
  const active = folders.find((f) => f.id === openFolder)
  if (active) {
    const items = inFolder(active.id)
    return (
      <div data-testid="folder-view">
        <div className="mb-3 flex items-center gap-2">
          <button type="button" onClick={() => setOpenFolder(null)} className="flex items-center rounded-lg py-1 pr-2 text-sm font-semibold text-clay" data-testid="folder-back">
            <ChevronLeft size={18} /> 서랍
          </button>
        </div>
        <div className="mb-4 flex items-center gap-3">
          <FolderChar id={active.id} count={items.length} className="h-12 w-12 flex-none" />
          <h1 className="min-w-0 flex-1 truncate text-2xl font-bold">{active.name}</h1>
          {items.length > 0 && <BookBtn onClick={() => onBook(active.name, items)} />}
          <button type="button" onClick={() => onFolderMenu(active)} aria-label="폴더 고치기" className="rounded-full p-2 text-neutral-500 active:bg-neutral-200">
            <MoreHorizontal size={20} />
          </button>
        </div>
        {items.length ? (
          <CaptureGrid items={items} onOpen={(i) => onOpen(items, i)} />
        ) : (
          <div className="py-12 text-center text-sm leading-relaxed text-neutral-500">
            <FolderChar id={active.id} count={0} className="mx-auto mb-2 h-24 w-24" />
            아직 비어 있어요. 이 폴더를 연 채로 「캡쳐 넣기」를 누르면 여기에 담겨요.
          </div>
        )}
      </div>
    )
  }
  const loose = captures.filter((c) => !c.folderId || !folders.some((f) => f.id === c.folderId))
  return (
    <div data-testid="drawer-tab">
      <div className="mb-6 grid grid-cols-3 gap-x-3 gap-y-4 sm:grid-cols-4 md:grid-cols-5">
        {folders.map((f) => (
          <button key={f.id} type="button" onClick={() => setOpenFolder(f.id)} className="min-w-0 text-center" data-testid="folder-card">
            <FolderChar id={f.id} count={inFolder(f.id).length} className="mx-auto block w-full max-w-[112px]" />
            <span className="mt-1 block truncate text-sm font-semibold">{f.name}</span>
            <span className="block text-xs text-neutral-500">{inFolder(f.id).length}장</span>
          </button>
        ))}
        <button type="button" onClick={onNewFolder} className="min-w-0 text-center" data-testid="folder-new">
          <NewFolderChar className="mx-auto block w-full max-w-[112px]" />
          <span className="mt-1 block text-sm font-semibold text-neutral-500">새 폴더</span>
        </button>
      </div>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-bold text-neutral-500">폴더에 넣지 않은 캡쳐 {loose.length ? loose.length : ''}</h2>
        {loose.length > 0 && <BookBtn onClick={() => onBook('폴더에 넣지 않은 캡쳐', loose)} />}
      </div>
      {loose.length ? (
        <CaptureGrid items={loose} onOpen={(i) => onOpen(loose, i)} />
      ) : (
        <p className="rounded-2xl bg-white px-4 py-6 text-center text-sm leading-relaxed text-neutral-500 ring-1 ring-black/5">
          「사이트」 탭에서 사이트를 둘러보고 캡쳐를 모아 보세요.
        </p>
      )}
    </div>
  )
}
