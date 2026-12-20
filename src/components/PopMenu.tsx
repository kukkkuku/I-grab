import { useEffect, useRef, useState, type ReactNode } from 'react'

/** 메뉴 한 줄. title은 고를 수 없는 작은 제목, 'sep'은 구분선 */
export type MenuRow = { label: string; icon?: ReactNode; onClick: () => void; danger?: boolean; testid?: string } | { title: string } | 'sep'

/** 단추를 누르면 그 자리에서 펼쳐지는 작은 목록(아이폰 앱의 Menu와 같은 역할) */
export default function PopMenu({
  rows,
  label,
  children,
  className = '',
  up = false,
  dark = false,
  testid,
  wrap = '',
}: {
  /** 바깥 칸에 붙일 class(줄 안에서 넓게 차지할 때) */
  wrap?: string
  rows: MenuRow[]
  /** 단추의 음성 라벨 */
  label: string
  children: ReactNode
  className?: string
  /** 화면 아래쪽 단추면 위로 펼친다 */
  up?: boolean
  dark?: boolean
  testid?: string
}) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open])
  // 목록이 화면 밖으로 나가면 반대쪽에 붙인다
  const [side, setSide] = useState<'right' | 'left'>('right')
  useEffect(() => {
    if (!open || !box.current) return
    const r = box.current.getBoundingClientRect()
    setSide(r.right - 236 < 8 ? 'left' : 'right')
  }, [open])
  const shown = rows.filter((r, i) => !(r === 'sep' && (i === 0 || i === rows.length - 1 || rows[i - 1] === 'sep')))
  return (
    <div ref={box} className={`relative ${wrap}`} onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
      <button type="button" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)} className={className} data-testid={testid}>
        {children}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} role="presentation" />
          <div
            role="menu"
            className={`absolute z-50 w-[236px] max-w-[calc(100vw-24px)] overflow-hidden rounded-2xl py-1 shadow-[0_12px_32px_rgba(0,0,0,0.22)] ring-1 ${dark ? 'bg-neutral-800 text-white ring-white/10' : 'bg-white text-ink ring-black/5'} ${up ? 'bottom-full mb-2' : 'top-full mt-1'} ${side === 'right' ? 'right-0' : 'left-0'}`}
          >
            {shown.map((r, i) =>
              r === 'sep' ? (
                <hr key={i} className={`my-1 ${dark ? 'border-white/10' : 'border-black/5'}`} />
              ) : 'title' in r ? (
                <p key={i} className={`px-4 pb-0.5 pt-2 text-xs font-semibold ${dark ? 'text-white/50' : 'text-neutral-500'}`}>
                  {r.title}
                </p>
              ) : (
                <button
                  key={i}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false)
                    r.onClick()
                  }}
                  className={`flex min-h-[44px] w-full items-center gap-2.5 px-4 text-left text-[15px] font-medium ${r.danger ? 'text-red-600' : ''} ${dark ? 'active:bg-white/10' : 'active:bg-neutral-100'}`}
                  data-testid={r.testid}
                >
                  {r.icon && <span className="flex-none opacity-70">{r.icon}</span>}
                  <span className="min-w-0 flex-1 truncate">{r.label}</span>
                </button>
              ),
            )}
          </div>
        </>
      )}
    </div>
  )
}
