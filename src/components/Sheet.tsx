import { useEffect, type ReactNode } from 'react'
import { X } from 'lucide-react'

/** 아래에서 올라오는 창(폰) · 가운데 창(큰 화면) */
export default function Sheet({ title, onClose, children, foot }: { title: string; onClose: () => void; children: ReactNode; foot?: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', k)
      document.body.style.overflow = prev
    }
  }, [onClose])
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose} role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="sheet-in sheet-h flex w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-paper shadow-xl sm:rounded-3xl"
        style={{ paddingBottom: 'var(--safe-bottom)' }}
      >
        <div className="flex items-center justify-between px-5 pb-2 pt-4">
          <h2 className="text-lg font-bold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="닫기" className="-mr-2 rounded-full p-2 text-neutral-500 active:bg-neutral-200">
            <X size={22} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">{children}</div>
        {foot && <div className="border-t border-black/5 px-5 py-3">{foot}</div>}
      </div>
    </div>
  )
}
