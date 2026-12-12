import { useState } from 'react'
import Sheet from './Sheet'

/** 이름 받기(새로 만들기 · 이름 바꾸기) + 지우기. 스크랩북이면 어느 폴더에 둘지도 고른다 */
export default function NameDialog({
  title,
  initial = '',
  onClose,
  onSave,
  onRemove,
  removeLabel = '지우기',
  removeNote,
  placeholder = '예: 대시보드, 온보딩, 패션',
  shelves,
  shelfId,
}: {
  title: string
  initial?: string
  onClose: () => void
  onSave: (name: string, shelfId?: string) => void
  onRemove?: () => void
  removeLabel?: string
  removeNote?: string
  placeholder?: string
  shelves?: { id: string; name: string }[]
  shelfId?: string
}) {
  const [name, setName] = useState(initial)
  const [shelf, setShelf] = useState(shelfId ?? '')
  const ok = name.trim().length > 0
  return (
    <Sheet
      title={title}
      onClose={onClose}
      foot={
        <div className="flex gap-2">
          {onRemove && (
            <button type="button" onClick={onRemove} className="rounded-xl px-4 py-3 text-[15px] font-semibold text-red-600 active:bg-red-50">
              {removeLabel}
            </button>
          )}
          <button type="button" disabled={!ok} onClick={() => onSave(name.trim(), shelf || undefined)} className="flex-1 rounded-xl bg-ink py-3 text-[15px] font-bold text-white disabled:opacity-40" data-testid="name-save">
            저장
          </button>
        </div>
      }
    >
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && ok && onSave(name.trim(), shelf || undefined)}
        placeholder={placeholder}
        className="w-full rounded-xl border border-neutral-300 bg-white px-3 py-2.5 text-[15px] outline-none focus:border-clay"
        data-testid="name-input"
      />
      {shelves && shelves.length > 0 && (
        <>
          <label htmlFor="nd-shelf" className="mb-1 mt-3 block text-sm font-semibold text-neutral-600">
            폴더
          </label>
          <select id="nd-shelf" value={shelf} onChange={(e) => setShelf(e.target.value)} className="w-full rounded-xl border border-neutral-300 bg-white px-3 py-2.5 text-[15px] outline-none focus:border-clay" data-testid="name-shelf">
            <option value="">폴더 밖</option>
            {shelves.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </>
      )}
      {onRemove && removeNote && <p className="mt-2 text-xs text-neutral-500">{removeNote}</p>}
    </Sheet>
  )
}
