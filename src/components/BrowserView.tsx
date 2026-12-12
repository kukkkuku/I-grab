import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, Compass, Monitor, RotateCw, Smartphone, X } from 'lucide-react'
import CropView from './CropView'
import { fetchSiteHtml } from '../lib/siteFetch'
import { MSG, siteDoc } from '../lib/siteView'
import { hostOf } from '../lib/sites'
import type { Site } from '../lib/types'

export interface Shot {
  blob: Blob
  pageUrl: string
}

const PC_W = 1280

/** 앱 안 브라우저: 사이트를 띄워 둘러보고, 보이는 화면 · 페이지 전체를 캡쳐해 고른 부분을 담는다 */
export default function BrowserView({ site, onClose, onSave, onSafari }: { site: Site; onClose: () => void; onSave: (shots: Shot[]) => void; onSafari: (url: string) => void }) {
  const [stack, setStack] = useState<string[]>([site.url])
  const cur = stack[stack.length - 1]
  const [reload, setReload] = useState(0)
  const [st, setSt] = useState<{ k: 'loading' } | { k: 'ok'; html: string } | { k: 'error'; msg: string }>({ k: 'loading' })
  const [pc, setPc] = useState(false)
  const [busy, setBusy] = useState<'' | 'view' | 'full'>('')
  const [err, setErr] = useState('')
  const [shot, setShot] = useState<{ url: string; w: number; h: number } | null>(null)
  const [tray, setTray] = useState<Shot[]>([])
  const frame = useRef<HTMLIFrameElement>(null)
  const area = useRef<HTMLDivElement>(null)
  const [areaSize, setAreaSize] = useState({ w: 390, h: 600 })
  const pending = useRef<string>('')

  useEffect(() => {
    const ac = new AbortController()
    setSt({ k: 'loading' })
    setErr('')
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

  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (!frame.current || e.source !== frame.current.contentWindow) return
      const d = e.data as { t?: string; k?: string; href?: string; id?: string; url?: string; w?: number; h?: number; msg?: string } | null
      if (!d || d.t !== MSG) return
      if (d.k === 'link' && typeof d.href === 'string' && /^https?:\/\//i.test(d.href)) {
        setStack((s) => [...s, d.href!])
      } else if (d.k === 'shot' && d.id === pending.current && typeof d.url === 'string' && d.url.startsWith('data:image/')) {
        pending.current = ''
        setBusy('')
        setShot({ url: d.url, w: d.w ?? 1, h: d.h ?? 1 })
      } else if (d.k === 'shot-err' && d.id === pending.current) {
        pending.current = ''
        setBusy('')
        setErr(`캡쳐하지 못했어요. ${d.msg ?? ''}`.trim())
      }
    }
    window.addEventListener('message', on)
    return () => window.removeEventListener('message', on)
  }, [])

  const capture = (mode: 'view' | 'full') => {
    if (busy || st.k !== 'ok') return
    setErr('')
    const id = Math.random().toString(36).slice(2)
    pending.current = id
    setBusy(mode)
    // 폰 화면은 기기 해상도로, PC 화면은 너무 커지지 않게
    const scale = pc ? 1.5 : Math.min(3, Math.max(2, window.devicePixelRatio || 2))
    frame.current?.contentWindow?.postMessage({ t: MSG, k: 'capture', id, mode, scale, maxH: pc ? 8000 : 6000 }, '*')
    window.setTimeout(() => {
      if (pending.current === id) {
        pending.current = ''
        setBusy('')
        setErr('캡쳐가 너무 오래 걸려요. 「보이는 화면」으로 다시 해 보세요.')
      }
    }, 40000)
  }

  const scale = pc ? areaSize.w / PC_W : 1
  const path = (() => {
    try {
      const u = new URL(cur)
      return hostOf(cur) + (u.pathname === '/' ? '' : u.pathname)
    } catch {
      return cur
    }
  })()
  const tool = 'rounded-full p-2 text-neutral-600 active:bg-neutral-200'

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
            className="absolute left-0 top-0 origin-top-left border-0 bg-white"
            style={{ width: pc ? PC_W : '100%', height: pc ? areaSize.h / scale : '100%', transform: pc ? `scale(${scale})` : undefined }}
          />
        )}
        {busy && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/60">
            <p className="rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white">{busy === 'full' ? '페이지 전체를 찍는 중…' : '찍는 중…'}</p>
          </div>
        )}
      </div>

      <div className="border-t border-black/5 bg-paper px-3 pt-2" style={{ paddingBottom: 'calc(var(--safe-bottom) + 10px)' }}>
        {err && <p className="mb-1.5 text-xs text-red-700" role="alert">{err}</p>}
        <div className="flex items-center gap-2">
          <button type="button" disabled={st.k !== 'ok' || !!busy} onClick={() => capture('view')} className="flex-1 rounded-xl bg-ink py-3 text-[15px] font-bold text-white disabled:opacity-40" data-testid="shot-view">
            보이는 화면 캡쳐
          </button>
          <button type="button" disabled={st.k !== 'ok' || !!busy} onClick={() => capture('full')} className="flex-none rounded-xl border border-neutral-300 bg-white px-3 py-3 text-sm font-semibold disabled:opacity-40" data-testid="shot-full">
            페이지 전체
          </button>
          {tray.length > 0 && (
            <button type="button" onClick={() => onSave(tray)} className="flex-none rounded-xl bg-clay px-3 py-3 text-sm font-bold text-white" data-testid="tray-save">
              {tray.length}장 저장
            </button>
          )}
        </div>
      </div>

      {shot && (
        <CropView
          src={shot.url}
          w={shot.w}
          h={shot.h}
          onCancel={() => setShot(null)}
          onDone={(blob) => {
            setTray((t) => [...t, { blob, pageUrl: cur }])
            setShot(null)
          }}
        />
      )}
    </div>
  )
}
