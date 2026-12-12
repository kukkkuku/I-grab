import { useEffect, useRef, useState } from 'react'
import Sheet from './Sheet'
import { exportAll, importAll, listTrash, purgeCapture, restoreBuiltins, trashCaptures } from '../lib/db'
import { fmtDate } from '../lib/util'
import type { Capture } from '../lib/types'

/** 설정: 백업 · 가져오기 · 휴지통 · 기본 사이트 되살리기 · 버전 */
export default function SettingsDialog({ onClose, onChanged }: { onClose: () => void; onChanged: () => void }) {
  const [trash, setTrash] = useState<Capture[]>([])
  const [msg, setMsg] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const reload = () => void listTrash().then(setTrash)
  useEffect(reload, [])

  const backup = async () => {
    const b = await exportAll()
    const name = `레퍼런스 서랍 백업 ${fmtDate(Date.now())}.json`
    const f = new File([b], name, { type: 'application/json' })
    if (navigator.canShare?.({ files: [f] })) {
      try {
        await navigator.share({ files: [f] })
        return
      } catch (e) {
        if ((e as Error).name === 'AbortError') return
      }
    }
    const url = URL.createObjectURL(b)
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }
  const sec = 'mt-5 text-sm font-bold text-neutral-500'
  const btn = 'rounded-xl border border-neutral-300 bg-white px-3 py-2.5 text-sm font-semibold'
  return (
    <Sheet title="설정" onClose={onClose}>
      <h3 className={sec}>백업</h3>
      <p className="mt-1 text-xs leading-relaxed text-neutral-500">캡쳐는 이 기기의 브라우저 안에만 저장돼요. 가끔 백업 파일을 파일 앱 · 드라이브에 저장해 두세요.</p>
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={backup} className={btn}>백업 파일 만들기</button>
        <button type="button" onClick={() => file.current?.click()} className={btn}>백업 가져오기</button>
        <input
          ref={file}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            try {
              const n = await importAll(f)
              setMsg(`캡쳐 ${n}장을 가져왔어요.`)
              onChanged()
            } catch (er) {
              setMsg((er as Error).message || '가져오지 못했어요.')
            }
          }}
        />
      </div>
      {msg && <p className="mt-2 text-sm text-clay-dark" role="status">{msg}</p>}

      <h3 className={sec}>휴지통 {trash.length ? `${trash.length}장` : ''}</h3>
      <p className="mt-1 text-xs text-neutral-500">지운 캡쳐는 30일 동안 여기 있다가 사라져요.</p>
      {trash.length ? (
        <ul className="mt-2 grid grid-cols-3 gap-2">
          {trash.map((c) => (
            <li key={c.id} className="overflow-hidden rounded-xl bg-white ring-1 ring-black/5">
              <img src={c.thumb} alt="" className="aspect-square w-full object-cover object-top" />
              <div className="flex">
                <button type="button" onClick={async () => { await trashCaptures([c.id], false); reload(); onChanged() }} className="flex-1 py-1.5 text-xs font-semibold text-clay">되돌리기</button>
                <button type="button" onClick={async () => { await purgeCapture(c.id); reload() }} className="flex-1 py-1.5 text-xs text-neutral-500">완전히 지우기</button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-neutral-400">비어 있어요.</p>
      )}

      <h3 className={sec}>사이트</h3>
      <button type="button" onClick={async () => { await restoreBuiltins(); onChanged(); setMsg('숨긴 기본 사이트를 다시 꺼냈어요.') }} className={`${btn} mt-2`}>
        숨긴 기본 사이트 다시 보이기
      </button>

      <p className="mt-6 text-center text-xs text-neutral-400">
        {__BUILD_VERSION__} · {__BUILD_ID__} · {__BUILD_TIME__.slice(0, 16).replace('T', ' ')}
      </p>
    </Sheet>
  )
}
