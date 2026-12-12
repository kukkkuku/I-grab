import { useRef, useState } from 'react'

type Box = { x: number; y: number; w: number; h: number } // 0~1 비율

/** 캡쳐한 화면에서 필요한 부분만 고르기: 테두리 · 모서리를 끌어 영역을 정한다 */
export default function CropView({ src, w, h, onCancel, onDone }: { src: string; w: number; h: number; onCancel: () => void; onDone: (blob: Blob, w: number, h: number) => void }) {
  const [box, setBox] = useState<Box>({ x: 0, y: 0, w: 1, h: 1 })
  const wrap = useRef<HTMLDivElement>(null)
  const drag = useRef<{ mode: string; sx: number; sy: number; b: Box } | null>(null)
  const MIN = 0.06

  const down = (mode: string) => (e: React.PointerEvent) => {
    e.stopPropagation()
    ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
    drag.current = { mode, sx: e.clientX, sy: e.clientY, b: box }
  }
  const move = (e: React.PointerEvent) => {
    const d = drag.current
    const r = wrap.current?.getBoundingClientRect()
    if (!d || !r) return
    const dx = (e.clientX - d.sx) / r.width
    const dy = (e.clientY - d.sy) / r.height
    let { x, y, w: bw, h: bh } = d.b
    const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
    if (d.mode === 'move') {
      x = clamp(x + dx, 0, 1 - bw)
      y = clamp(y + dy, 0, 1 - bh)
    } else {
      if (d.mode.includes('l')) {
        const nx = clamp(x + dx, 0, x + bw - MIN)
        bw += x - nx
        x = nx
      }
      if (d.mode.includes('r')) bw = clamp(bw + dx, MIN, 1 - x)
      if (d.mode.includes('t')) {
        const ny = clamp(y + dy, 0, y + bh - MIN)
        bh += y - ny
        y = ny
      }
      if (d.mode.includes('b')) bh = clamp(bh + dy, MIN, 1 - y)
    }
    setBox({ x, y, w: bw, h: bh })
  }
  const up = () => (drag.current = null)

  const done = async () => {
    const img = new Image()
    img.src = src
    await img.decode()
    const sx = Math.round(box.x * w)
    const sy = Math.round(box.y * h)
    const cw = Math.max(1, Math.round(box.w * w))
    const ch = Math.max(1, Math.round(box.h * h))
    const c = document.createElement('canvas')
    c.width = cw
    c.height = ch
    c.getContext('2d')!.drawImage(img, sx, sy, cw, ch, 0, 0, cw, ch)
    c.toBlob((b) => b && onDone(b, cw, ch), 'image/jpeg', 0.9)
  }

  const whole = box.x === 0 && box.y === 0 && box.w === 1 && box.h === 1
  const handle = 'absolute h-7 w-7 rounded-full border-[3px] border-white bg-clay shadow'
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-neutral-950 text-white" data-testid="crop-view">
      <div className="flex items-center justify-between px-3 py-2" style={{ paddingTop: 'calc(var(--safe-top) + 6px)' }}>
        <button type="button" onClick={onCancel} className="rounded-lg px-2 py-1.5 text-sm font-semibold text-white/80">
          다시 찍기
        </button>
        <p className="text-sm text-white/70">필요한 부분만 남기세요</p>
        <button type="button" onClick={() => setBox({ x: 0, y: 0, w: 1, h: 1 })} className="rounded-lg px-2 py-1.5 text-sm font-semibold text-white/80">
          전체
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2" onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <div ref={wrap} className="relative mx-auto touch-none select-none" style={{ aspectRatio: `${w} / ${h}`, maxWidth: '100%', width: h / w > 2.5 ? '100%' : `min(100%, calc((100dvh - 180px) * ${w / h}))` }}>
          <img src={src} alt="캡쳐한 화면" draggable={false} className="absolute inset-0 h-full w-full" />
          {/* 고른 곳 밖은 어둡게 */}
          <div
            className="absolute border-2 border-white"
            style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%`, boxShadow: '0 0 0 9999px rgba(0,0,0,0.55)', cursor: 'move' }}
            onPointerDown={down('move')}
            data-testid="crop-box"
          >
            {(['tl', 'tr', 'bl', 'br'] as const).map((m) => (
              <span
                key={m}
                className={handle}
                style={{ left: m.includes('l') ? -14 : undefined, right: m.includes('r') ? -14 : undefined, top: m.includes('t') ? -14 : undefined, bottom: m.includes('b') ? -14 : undefined }}
                onPointerDown={down(m)}
                data-testid={`crop-${m}`}
              />
            ))}
            {(['t', 'b'] as const).map((m) => (
              <span key={m} className="absolute left-1/2 h-2.5 w-12 -translate-x-1/2 rounded-full bg-white shadow" style={{ top: m === 't' ? -6 : undefined, bottom: m === 'b' ? -6 : undefined }} onPointerDown={down(m)} />
            ))}
          </div>
        </div>
      </div>
      <div className="px-4 pt-2" style={{ paddingBottom: 'calc(var(--safe-bottom) + 12px)' }}>
        <button type="button" onClick={done} className="w-full rounded-xl bg-clay py-3.5 text-[15px] font-bold" data-testid="crop-done">
          {whole ? '이대로 담기' : '고른 부분 담기'}
        </button>
      </div>
    </div>
  )
}
