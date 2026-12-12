import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, Compass, Crop, ImageIcon, Monitor, RotateCw, ScrollText, Smartphone, SquareDashed, X } from 'lucide-react'
import CropView from './CropView'
import { fetchSiteHtml } from '../lib/siteFetch'
import { MSG, siteDoc } from '../lib/siteView'
import { hostOf } from '../lib/sites'
import type { Folder, Site } from '../lib/types'

export interface Shot {
  blob: Blob
  pageUrl: string
  /** 「그림 고르기」로 담은 그림의 원래 주소 */
  imageUrl?: string
}

type Mode = '' | 'pick' | 'region'
const PC_W = 1280

/** 이미지 변환 서비스(wsrv.nl)를 거쳐 그림 원본을 받는다(다른 사이트 그림은 바로 받을 수 없어서) */
async function fetchImage(src: string): Promise<Blob> {
  const tries = [`https://wsrv.nl/?url=${encodeURIComponent(src)}`, src]
  for (const u of tries) {
    try {
      const r = await fetch(u)
      if (!r.ok) continue
      const b = await r.blob()
      if (b.type.startsWith('image/') && b.size > 0) return b
    } catch {
      /* 다음 방법으로 */
    }
  }
  throw new Error('그림을 받지 못했어요.')
}

/** 앱 안 브라우저: 사이트를 띄워 둘러보고, 그림 고르기 · 영역 드래그 · 보이는 화면 · 페이지 전체로 담는다 */
export default function BrowserView({ site, books, bookId, setBookId, onClose, onSave, onSafari }: { site: Site; books: Folder[]; bookId: string | null; setBookId: (id: string | null) => void; onClose: () => void; onSave: (shots: Shot[]) => void; onSafari: (url: string) => void }) {
  const [stack, setStack] = useState<string[]>([site.url])
  const cur = stack[stack.length - 1]
  const [reload, setReload] = useState(0)
  const [st, setSt] = useState<{ k: 'loading' } | { k: 'ok'; html: string } | { k: 'error'; msg: string }>({ k: 'loading' })
  const [pc, setPc] = useState(false)
  const [mode, setMode] = useState<Mode>('')
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState<{ text: string; err?: boolean } | null>(null)
  const [shot, setShot] = useState<{ url: string; w: number; h: number } | null>(null)
  const [tray, setTray] = useState<Shot[]>([])
  const [drag, setDrag] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const area = useRef<HTMLDivElement>(null)
  const [areaSize, setAreaSize] = useState({ w: 390, h: 600 })
  const pending = useRef<{ id: string; direct: boolean } | null>(null)
  const curRef = useRef(cur)
  curRef.current = cur

  useEffect(() => {
    const ac = new AbortController()
    setSt({ k: 'loading' })
    setNote(null)
    setMode('')
    fetchSiteHtml(cur, ac.signal)
      .then((html) => !ac.signal.aborted && setSt({ k: 'ok', html }))
      .catch((e: Error) => !ac.signal.aborted && e.name !== 'AbortError' && setSt({ k: 'error', msg: e.message || '불러오지 못했어요.' }))
    return () => ac.abort()
  }, [cur, reload])
  const doc = useMemo(() => (st.k === 'ok' ? siteDoc(st.html, cur) : ''), [st, cur])

  useEffect(() => {
    const el = area.current
    if (!el) return
    const ro = new ResizeObserver(() => setAreaSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // 모드를 iframe 안에 알린다(그림 고르기일 땐 링크를 눌러도 이동하지 않음)
  useEffect(() => {
    const send = () => frame.current?.contentWindow?.postMessage({ t: MSG, k: 'mode', mode: mode === 'pick' ? 'pick' : '' }, '*')
    send()
    // 화면이 아직 준비 중이면 알림을 놓칠 수 있어 잠깐 동안 되풀이해 보낸다
    const timer = window.setInterval(send, 600)
    const stop = window.setTimeout(() => clearInterval(timer), mode === 'pick' ? 600000 : 3000)
    return () => {
      clearInterval(timer)
      clearTimeout(stop)
    }
  }, [mode, doc])

  useEffect(() => {
    if (!note || note.err) return
    const t = setTimeout(() => setNote(null), 2200)
    return () => clearTimeout(t)
  }, [note])

  const add = (s: Shot) => {
    setTray((t) => [...t, s])
    setNote({ text: '담았어요. 계속 둘러보며 더 담을 수 있어요' })
  }

  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (!frame.current || e.source !== frame.current.contentWindow) return
      const d = e.data as { t?: string; k?: string; href?: string; id?: string; url?: string; w?: number; h?: number; msg?: string; src?: string; a?: number; b?: number; rect?: { x: number; y: number; w: number; h: number } } | null
      if (!d || d.t !== MSG) return
      if (d.k === 'ready') {
        frame.current.contentWindow?.postMessage({ t: MSG, k: 'mode', mode: modeRef.current === 'pick' ? 'pick' : '' }, '*')
      } else if (d.k === 'link' && typeof d.href === 'string' && /^https?:\/\//i.test(d.href)) {
        setStack((s) => [...s, d.href!])
      } else if (d.k === 'pick' && typeof d.src === 'string' && /^https?:\/\//i.test(d.src)) {
        const src = d.src
        setBusy('그림 받는 중…')
        fetchImage(src)
          .then((blob) => add({ blob, pageUrl: curRef.current, imageUrl: src }))
          .catch(() => setNote({ text: '이 그림은 받지 못했어요. 「영역」으로 드래그해서 담아 보세요.', err: true }))
          .finally(() => setBusy(''))
      } else if (d.k === 'progress' && pending.current && d.id === pending.current.id && typeof d.a === 'number' && typeof d.b === 'number' && d.b > 0) {
        setBusy(`찍는 중… ${Math.round((d.a / d.b) * 100)}%`)
      } else if (d.k === 'pick-box' && d.rect) {
        // 그림 파일이 아닌 곳(그려진 칸 등): 그 칸을 찍어 담는다
        captureRef.current('region', d.rect)
      } else if (d.k === 'pick-none') {
        setNote({ text: '그 자리에서 그림을 못 찾았어요. 그림 위를 눌러 주세요.', err: true })
      } else if (d.k === 'shot' && pending.current && d.id === pending.current.id && typeof d.url === 'string' && d.url.startsWith('data:image/')) {
        const direct = pending.current.direct
        pending.current = null
        setBusy('')
        if (direct) {
          // 영역 드래그: 고른 칸을 바로 담는다
          void fetch(d.url)
            .then((r) => r.blob())
            .then((blob) => add({ blob, pageUrl: curRef.current }))
        } else setShot({ url: d.url, w: d.w ?? 1, h: d.h ?? 1 })
      } else if (d.k === 'shot-err' && pending.current && d.id === pending.current.id) {
        pending.current = null
        setBusy('')
        setNote({ text: `캡쳐하지 못했어요. ${d.msg ?? ''}`.trim(), err: true })
      }
    }
    window.addEventListener('message', on)
    return () => window.removeEventListener('message', on)
  }, [])
  const modeRef = useRef<Mode>('')
  modeRef.current = mode

  const scale = pc ? areaSize.w / PC_W : 1
  const capture = (kind: 'view' | 'full' | 'region', rect?: { x: number; y: number; w: number; h: number }) => {
    if (busy || st.k !== 'ok') return
    setNote(null)
    const id = Math.random().toString(36).slice(2)
    pending.current = { id, direct: kind === 'region' }
    setBusy(kind === 'full' ? '페이지 전체를 찍는 중…' : '찍는 중…')
    const sc = pc ? 1.5 : Math.min(3, Math.max(2, window.devicePixelRatio || 2))
    frame.current?.contentWindow?.postMessage({ t: MSG, k: 'capture', id, mode: kind, rect, scale: sc, maxH: pc ? 8000 : 6000 }, '*')
    window.setTimeout(() => {
      if (pending.current?.id === id) {
        pending.current = null
        setBusy('')
        setNote({ text: '캡쳐가 너무 오래 걸려요. 「영역 드래그」로 작게 골라 다시 해 보세요.', err: true })
      }
    }, 70000)
  }

  const captureRef = useRef(capture)
  captureRef.current = capture

  // 영역 드래그: iframe 위에 덮은 칸에서 손가락으로 사각형을 그린다
  const pt = (e: React.PointerEvent) => {
    const r = area.current!.getBoundingClientRect()
    return { x: Math.max(0, Math.min(r.width, e.clientX - r.left)), y: Math.max(0, Math.min(r.height, e.clientY - r.top)) }
  }
  const box = drag ? { x: Math.min(drag.x0, drag.x1), y: Math.min(drag.y0, drag.y1), w: Math.abs(drag.x1 - drag.x0), h: Math.abs(drag.y1 - drag.y0) } : null
  const finishDrag = () => {
    if (box && box.w > 12 && box.h > 12) {
      // 화면 좌표 → iframe 안 좌표(PC 화면은 줄여 보여 주므로 되돌린다)
      capture('region', { x: box.x / scale, y: box.y / scale, w: box.w / scale, h: box.h / scale })
      setMode('')
    }
    setDrag(null)
  }

  const path = (() => {
    try {
      const u = new URL(cur)
      return hostOf(cur) + (u.pathname === '/' ? '' : u.pathname)
    } catch {
      return cur
    }
  })()
  const tool = 'rounded-full p-2 text-neutral-600 active:bg-neutral-200'
  const opt = (on: boolean) => `flex flex-1 flex-col items-center gap-0.5 rounded-xl py-2 text-[11px] font-semibold disabled:opacity-40 ${on ? 'bg-clay text-white' : 'bg-white text-ink ring-1 ring-black/10'}`
  const ready = st.k === 'ok' && !busy

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-paper" data-testid="browser">
      <div className="flex items-center gap-1 border-b border-black/5 px-2 pb-2" style={{ paddingTop: 'calc(var(--safe-top) + 6px)' }}>
        <button type="button" onClick={() => (tray.length ? onSave(tray) : onClose())} aria-label="닫기" className={tool}>
          <X size={22} />
        </button>
        <button type="button" disabled={stack.length < 2} onClick={() => setStack((s) => s.slice(0, -1))} aria-label="이전 화면" className={`${tool} disabled:opacity-30`} data-testid="browser-back">
          <ChevronLeft size={22} />
        </button>
        <div className="min-w-0 flex-1 rounded-xl bg-neutral-100 px-3 py-1.5">
          <p className="truncate text-[11px] font-bold text-clay">{site.name}</p>
          <p className="truncate text-xs text-neutral-500" data-testid="browser-url">{path}</p>
        </div>
        <button type="button" onClick={() => setReload((n) => n + 1)} aria-label="다시 불러오기" className={tool}>
          <RotateCw size={19} />
        </button>
        <button type="button" onClick={() => setPc((v) => !v)} aria-label={pc ? '폰 화면으로' : 'PC 화면으로'} className={`${tool} ${pc ? 'bg-ink !text-white' : ''}`} data-testid="browser-pc">
          {pc ? <Monitor size={19} /> : <Smartphone size={19} />}
        </button>
        <button type="button" onClick={() => onSafari(cur)} aria-label="Safari로 열기" className={tool}>
          <Compass size={19} />
        </button>
      </div>

      {/* 담을 스크랩북: 고르지 않으면 저장할 때 사이트 이름으로 새로 만든다 */}
      <label className="flex items-center gap-2 border-b border-black/5 bg-paper px-3 py-1.5 text-xs">
        <span className="flex-none font-semibold text-neutral-500">담을 스크랩북</span>
        <select value={bookId ?? ''} onChange={(e) => setBookId(e.target.value || null)} className="min-w-0 flex-1 rounded-lg border border-neutral-300 bg-white px-2 py-1.5 text-[13px] font-semibold" data-testid="browser-book">
          <option value="">+ 새로 만들기 ({site.name})</option>
          {books.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </label>
      <div ref={area} className="relative min-h-0 flex-1 overflow-hidden bg-white">
        {st.k === 'loading' && <p className="absolute inset-x-0 top-1/3 text-center text-sm text-neutral-500">사이트를 불러오는 중… (10초쯤 걸릴 수 있어요)</p>}
        {st.k === 'error' && (
          <div className="absolute inset-x-6 top-1/4 text-center">
            <p className="text-sm leading-relaxed text-neutral-600" role="alert">{st.msg}</p>
            <div className="mt-3 flex justify-center gap-2">
              <button type="button" onClick={() => setReload((n) => n + 1)} className="rounded-xl border border-neutral-300 px-4 py-2 text-sm font-semibold">다시 불러오기</button>
              <button type="button" onClick={() => onSafari(cur)} className="rounded-xl bg-ink px-4 py-2 text-sm font-bold text-white">Safari로 열기</button>
            </div>
          </div>
        )}
        {st.k === 'ok' && (
          <iframe
            key={doc.length + cur}
            ref={frame}
            title={`${site.name} 화면`}
            srcDoc={doc}
            sandbox="allow-scripts"
            referrerPolicy="no-referrer"
            data-testid="browser-frame"
            onLoad={() => frame.current?.contentWindow?.postMessage({ t: MSG, k: 'mode', mode: modeRef.current === 'pick' ? 'pick' : '' }, '*')}
            className="absolute left-0 top-0 origin-top-left border-0 bg-white"
            // 아이폰 Safari는 iframe을 안 내용 폭만큼 넓혀 버린다(데스크톱 화면으로 그려짐). width 1px + min-width 100%로 화면 폭에 묶는다
            style={pc ? { width: PC_W, minWidth: PC_W, height: areaSize.h / scale, transform: `scale(${scale})` } : { width: 1, minWidth: '100%', height: '100%' }}
          />
        )}
        {mode === 'region' && st.k === 'ok' && (
          <div
            className="absolute inset-0 touch-none bg-black/25"
            data-testid="region-layer"
            onPointerDown={(e) => {
              ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
              const p = pt(e)
              setDrag({ x0: p.x, y0: p.y, x1: p.x, y1: p.y })
            }}
            onPointerMove={(e) => drag && setDrag({ ...drag, ...((p) => ({ x1: p.x, y1: p.y }))(pt(e)) })}
            onPointerUp={finishDrag}
            onPointerCancel={() => setDrag(null)}
          >
            {!box && <p className="pointer-events-none absolute inset-x-0 top-1/3 text-center text-sm font-semibold text-white drop-shadow">담을 곳을 손가락으로 끌어 사각형을 그리세요</p>}
            {box && <div className="pointer-events-none absolute border-2 border-white bg-white/10" style={{ left: box.x, top: box.y, width: box.w, height: box.h, boxShadow: '0 0 0 9999px rgba(0,0,0,0.35)' }} />}
          </div>
        )}
        {mode === 'pick' && <p className="pointer-events-none absolute inset-x-0 top-2 mx-auto w-fit rounded-full bg-clay px-3 py-1.5 text-xs font-bold text-white shadow">담을 그림을 누르세요</p>}
        {busy && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/60">
            <p className="rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white">{busy}</p>
          </div>
        )}
        {note && (
          <p className={`absolute inset-x-3 bottom-3 rounded-xl px-3 py-2 text-center text-xs font-semibold shadow ${note.err ? 'bg-red-50 text-red-700' : 'bg-ink text-white'}`} role="status">
            {note.text}
          </p>
        )}
      </div>

      <div className="border-t border-black/5 bg-paper px-3 pt-2" style={{ paddingBottom: 'calc(var(--safe-bottom) + 10px)' }}>
        <div className="flex items-stretch gap-1.5">
          <button type="button" disabled={!ready} onClick={() => setMode(mode === 'pick' ? '' : 'pick')} className={opt(mode === 'pick')} data-testid="mode-pick">
            <ImageIcon size={19} /> 그림 고르기
          </button>
          <button type="button" disabled={!ready} onClick={() => setMode(mode === 'region' ? '' : 'region')} className={opt(mode === 'region')} data-testid="mode-region">
            <SquareDashed size={19} /> 영역 드래그
          </button>
          <button type="button" disabled={!ready} onClick={() => { setMode(''); capture('view') }} className={opt(false)} data-testid="shot-view">
            <Crop size={19} /> 보이는 화면
          </button>
          <button type="button" disabled={!ready} onClick={() => { setMode(''); capture('full') }} className={opt(false)} data-testid="shot-full">
            <ScrollText size={19} /> 페이지 전체
          </button>
          <button type="button" disabled={!tray.length} onClick={() => onSave(tray)} className="flex w-16 flex-none flex-col items-center justify-center rounded-xl bg-ink text-white disabled:opacity-30" data-testid="tray-save">
            <span className="text-lg font-bold leading-none">{tray.length}</span>
            <span className="text-[11px] font-semibold">저장</span>
          </button>
        </div>
      </div>

      {shot && (
        <CropView
          src={shot.url}
          w={shot.w}
          h={shot.h}
          onCancel={() => setShot(null)}
          onDone={(blob) => {
            add({ blob, pageUrl: cur })
            setShot(null)
          }}
        />
      )}
    </div>
  )
}
