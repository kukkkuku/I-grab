import { useState } from 'react'
import Sheet from './Sheet'

/** 폴더 이름 받기(새 폴더 · 이름 바꾸기) + 폴더 지우기 */
export default function NameDialog({ title, initial = '', onClose, onSave, onRemove }: { title: string; initial?: string; onClose: () => void; onSave: (name: string) => void; onRemove?: () => void }) {
  const [name, setName] = useState(initial)
  const ok = name.trim().length > 0
  return (
    <Sheet
      title={title}
      onClose={onClose}
      foot={
        <div className="flex gap-2">
          {onRemove && (
            <button type="button" onClick={onRemove} className="rounded-xl px-4 py-3 text-[15px] font-semibold text-red-600 active:bg-red-50">
              폴더 지우기
            </button>
          )}
          <button type="button" disabled={!ok} onClick={() => onSave(name.trim())} className="flex-1 rounded-xl bg-ink py-3 text-[15px] font-bold text-white disabled:opacity-40" data-testid="name-save">
            저장
          </button>
        </div>
      }
    >
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && ok && onSave(name.trim())}
        placeholder="예: 대시보드, 온보딩, 컬러"
        className="w-full rounded-xl border border-neutral-300 bg-white px-3 py-2.5 text-[15px] outline-none focus:border-clay"
        data-testid="name-input"
      />
      {onRemove && <p className="mt-2 text-xs text-neutral-500">폴더를 지워도 안의 캡쳐는 지워지지 않고 「폴더에 넣지 않은 캡쳐」로 가요.</p>}
    </Sheet>
  )
}
