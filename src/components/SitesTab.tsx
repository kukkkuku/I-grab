import { useState } from 'react'
import { Compass, MoreHorizontal, Plus } from 'lucide-react'
import SiteBadge from './SiteBadge'
import { hostOf } from '../lib/sites'
import type { Capture, Site } from '../lib/types'

/** 레퍼런스 사이트 목록: 누르면 사이트가 열리고, 돌아오면 캡쳐를 넣을지 묻는다 */
export default function SitesTab({ sites, captures, onBrowse, onVisit, onShowCaptures, onAdd, onEdit }: { sites: Site[]; captures: Capture[]; onBrowse: (s: Site) => void; onVisit: (s: Site) => void; onShowCaptures: (s: Site) => void; onAdd: () => void; onEdit: (s: Site) => void }) {
  const [cat, setCat] = useState('')
  const shown = sites.filter((s) => !s.hidden)
  const cats = [...new Set(shown.map((s) => s.category))]
  const list = cat ? shown.filter((s) => s.category === cat) : shown
  const count = (id: string) => captures.filter((c) => c.siteId === id).length
  const chip = (on: boolean) => `flex-none rounded-full px-3 py-1.5 text-sm font-semibold ${on ? 'bg-ink text-white' : 'bg-white text-neutral-600 ring-1 ring-black/10'}`
  return (
    <div data-testid="sites-tab">
      <p className="mb-3 text-sm leading-relaxed text-neutral-500">사이트를 누르면 앱 안에서 열려요. 둘러보다 「캡쳐」로 바로 담으세요. 앱에서 잘 안 보이는 사이트는 나침반을 눌러 Safari로 여세요.</p>
      <div className="-mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4 pb-1">
        <button type="button" className={chip(!cat)} onClick={() => setCat('')}>전체</button>
        {cats.map((c) => (
          <button key={c} type="button" className={chip(cat === c)} onClick={() => setCat(c)}>
            {c}
          </button>
        ))}
      </div>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {list.map((s) => {
          const n = count(s.id)
          return (
            <li key={s.id} className="flex min-w-0 items-center gap-3 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-black/5">
              <button type="button" onClick={() => onBrowse(s)} className="flex min-w-0 flex-1 items-center gap-3 text-left" data-testid={`site-${s.id}`}>
                <SiteBadge name={s.name} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1 text-[15px] font-bold">
                    <span className="truncate">{s.name}</span>
                  </span>
                  <span className="block truncate text-xs text-neutral-500">
                    <b className="font-semibold text-clay">{s.category}</b> · {s.note || hostOf(s.url)}
                  </span>
                </span>
              </button>
              {n > 0 && (
                <button type="button" onClick={() => onShowCaptures(s)} className="flex-none rounded-full bg-clay-soft px-2.5 py-1 text-xs font-bold text-clay-dark" aria-label={`${s.name} 캡쳐 ${n}장 보기`}>
                  {n}장
                </button>
              )}
              <a href={s.url} target="_blank" rel="noopener noreferrer" onClick={() => onVisit(s)} aria-label={`${s.name} Safari로 열기`} className="flex-none rounded-full p-1.5 text-neutral-400 active:bg-neutral-100">
                <Compass size={18} />
              </a>
              <button type="button" onClick={() => onEdit(s)} aria-label={`${s.name} 고치기`} className="-mr-1 flex-none rounded-full p-1.5 text-neutral-400 active:bg-neutral-100">
                <MoreHorizontal size={18} />
              </button>
            </li>
          )
        })}
      </ul>
      <button type="button" onClick={onAdd} className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-neutral-300 py-3 text-sm font-semibold text-neutral-500" data-testid="site-add">
        <Plus size={18} /> 사이트 추가
      </button>
    </div>
  )
}
