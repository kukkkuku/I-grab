import { useState } from 'react'
import Sheet from './Sheet'
import { normalizeUrl } from '../lib/sites'
import { uid } from '../lib/util'
import type { Site } from '../lib/types'

/** 사이트 추가 · 고치기 · 지우기 */
export default function SiteDialog({ site, categories, nextOrder, onClose, onSave, onRemove }: { site?: Site; categories: string[]; nextOrder: number; onClose: () => void; onSave: (s: Site) => void; onRemove: (s: Site) => void }) {
  const [name, setName] = useState(site?.name ?? '')
  const [url, setUrl] = useState(site?.url ?? '')
  const [category, setCategory] = useState(site?.category ?? '')
  const [note, setNote] = useState(site?.note ?? '')
  const [err, setErr] = useState('')
  const input = 'w-full rounded-xl border border-neutral-300 bg-white px-3 py-2.5 text-[15px] outline-none focus:border-clay'
  const label = 'mb-1 mt-3 block text-sm font-semibold text-neutral-600'
  const save = () => {
    const u = normalizeUrl(url)
    if (!u) return setErr('사이트 주소를 확인해 주세요.')
    const n = name.trim() || new URL(u).hostname.replace(/^www\./, '')
    onSave({ ...(site ?? { id: uid(), order: nextOrder }), name: n, url: u, category: category.trim() || '기타', note: note.trim() || undefined })
  }
  return (
    <Sheet
      title={site ? '사이트 고치기' : '사이트 추가'}
      onClose={onClose}
      foot={
        <div className="flex gap-2">
          {site && (
            <button type="button" onClick={() => onRemove(site)} className="rounded-xl px-4 py-3 text-[15px] font-semibold text-red-600 active:bg-red-50" data-testid="site-remove">
              {site.builtin ? '목록에서 숨기기' : '지우기'}
            </button>
          )}
          <button type="button" onClick={save} className="flex-1 rounded-xl bg-ink py-3 text-[15px] font-bold text-white" data-testid="site-save">
            저장
          </button>
        </div>
      }
    >
      <label className={label} htmlFor="s-url">주소</label>
      <input id="s-url" value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" placeholder="예: savee.com" className={input} data-testid="site-url" />
      <label className={label} htmlFor="s-name">이름</label>
      <input id="s-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="비워 두면 주소로" className={input} data-testid="site-name" />
      <label className={label} htmlFor="s-cat">분류</label>
      <input id="s-cat" value={category} onChange={(e) => setCategory(e.target.value)} list="s-cats" placeholder="예: 웹 디자인" className={input} />
      <datalist id="s-cats">
        {categories.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <label className={label} htmlFor="s-note">한 줄 설명</label>
      <input id="s-note" value={note} onChange={(e) => setNote(e.target.value)} className={input} />
      {err && <p className="mt-2 text-sm text-red-700" role="alert">{err}</p>}
      {site?.builtin && <p className="mt-3 text-xs text-neutral-500">기본 사이트는 지우면 숨겨지고, 설정에서 다시 꺼낼 수 있어요. 모은 캡쳐는 그대로 남아요.</p>}
    </Sheet>
  )
}
