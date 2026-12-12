import { useEffect, useRef, useState } from 'react'

// 카드 끌어서 스크랩북에 넣기(독서 아틀라스의 끌어 넣기와 같은 방식)
// 손가락: 꾹 눌렀다가(0.4초) 끌기. 그 전에 손가락이 움직이면 평소처럼 스크롤. 마우스: 누른 채 조금 움직이면 바로 끌기
// 놓을 곳은 data-drop 속성(스크랩북 id 또는 'new')으로 찾는다.
const HOLD_MS = 400
const SLOP = 8

export interface DragState<T> {
  c: T
  x: number
  y: number
  over: string | null
}

export function useCardDrag<T>(onDrop: (c: T, target: string) => void) {
  const [drag, setDrag] = useState<DragState<T> | null>(null)
  const dragRef = useRef<DragState<T> | null>(null)
  dragRef.current = drag
  const press = useRef<{ c: T; x: number; y: number; mouse: boolean; timer: number } | null>(null)
  const suppressClick = useRef(false)
  const onDropRef = useRef(onDrop)
  onDropRef.current = onDrop

  const targetAt = (x: number, y: number): string | null => {
    const el = document.elementFromPoint(x, y)?.closest('[data-drop]') as HTMLElement | null
    return el?.dataset.drop ?? null
  }

  const begin = (c: T, x: number, y: number) => {
    navigator.vibrate?.(15)
    setDrag({ c, x, y, over: targetAt(x, y) })
  }

  const onPressStart = (c: T, e: React.PointerEvent) => {
    if (e.button !== 0) return
    const mouse = e.pointerType === 'mouse'
    const p = { c, x: e.clientX, y: e.clientY, mouse, timer: 0 }
    if (!mouse) p.timer = window.setTimeout(() => press.current === p && begin(c, p.x, p.y), HOLD_MS)
    press.current = p
  }

  useEffect(() => {
    let raf = 0
    let lastY = 0
    // 위 · 아래 끝으로 끌면 화면이 저절로 넘어간다
    const autoScroll = () => {
      raf = 0
      if (!dragRef.current) return
      const edge = 90
      const v = lastY < edge ? -(edge - lastY) / 6 : lastY > innerHeight - edge ? (lastY - (innerHeight - edge)) / 6 : 0
      if (v) {
        window.scrollBy(0, v)
        raf = requestAnimationFrame(autoScroll)
      }
    }
    const move = (x: number, y: number, ev: Event) => {
      const p = press.current
      const d = dragRef.current
      if (d) {
        ev.preventDefault()
        lastY = y
        setDrag({ ...d, x, y, over: targetAt(x, y) })
        if (!raf) raf = requestAnimationFrame(autoScroll)
        return
      }
      if (!p) return
      const moved = Math.hypot(x - p.x, y - p.y) > SLOP
      if (!moved) return
      if (p.mouse) begin(p.c, x, y)
      else {
        // 꾹 누르기 전에 움직였으면 스크롤로 본다
        clearTimeout(p.timer)
        press.current = null
      }
    }
    const end = () => {
      const p = press.current
      if (p) clearTimeout(p.timer)
      press.current = null
      const d = dragRef.current
      if (d) {
        suppressClick.current = true
        setTimeout(() => (suppressClick.current = false), 50)
        if (d.over) onDropRef.current(d.c, d.over)
        setDrag(null)
      }
    }
    const tm = (e: TouchEvent) => move(e.touches[0].clientX, e.touches[0].clientY, e)
    const mm = (e: MouseEvent) => move(e.clientX, e.clientY, e)
    const click = (e: MouseEvent) => {
      if (suppressClick.current) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    document.addEventListener('touchmove', tm, { passive: false })
    document.addEventListener('mousemove', mm)
    document.addEventListener('touchend', end)
    document.addEventListener('touchcancel', end)
    document.addEventListener('mouseup', end)
    document.addEventListener('click', click, true)
    return () => {
      document.removeEventListener('touchmove', tm)
      document.removeEventListener('mousemove', mm)
      document.removeEventListener('touchend', end)
      document.removeEventListener('touchcancel', end)
      document.removeEventListener('mouseup', end)
      document.removeEventListener('click', click, true)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [])

  return { drag, onPressStart }
}
