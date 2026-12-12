import { useState } from 'react'
import { Search } from 'lucide-react'
import CaptureGrid from './CaptureGrid'
import { BookBtn } from './DrawerTab'
import type { Capture } from '../lib/types'

/** 전체 모아보기: 사이트 · 태그 · 글자로 걸러 보기 */
export default function AllTab({ captures, siteFilter, setSiteFilter, onOpen, onBook }: { captures: Capture[]; siteFilter: string; setSiteFilter: (s: string) => void; onOpen: (list: Capture[], i: number) => void; onBook: (title: string, list: Capture[]) => void }) {
  const [tag, setTag] = useState('')
  const [q, setQ] = useState('')
  const sites = [...new Map(captures.filter((c) => c.siteName).map((c) => [c.siteName!, c.siteName!])).values()]
  const tags = [...new Set(captures.flatMap((c) => c.tags))]
  const ql = q.trim().toLowerCase()
  const list = captures.filter(
    (c) =>
      (!siteFilter || c.siteName === siteFilter) &&
      (!tag || c.tags.includes(tag)) &&
      (!ql || [c.memo, c.siteName, ...c.tags].some((s) => s?.toLowerCase().includes(ql))),
  )
  const chip = (on: boolean) => `flex-none rounded-full px-3 py-1.5 text-sm font-semibold ${on ? 'bg-ink text-white' : 'bg-white text-neutral-600 ring-1 ring-black/10'}`
  return (
    <div data-testid="all-tab">
      <label className="mb-2 flex items-center gap-2 rounded-xl bg-white px-3 py-2 ring-1 ring-black/10">
        <Search size={18} className="text-neutral-400" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="메모 · 태그 · 사이트 찾기" className="min-w-0 flex-1 bg-transparent text-[15px] outline-none" />
      </label>
      {sites.length > 0 && (
        <div className="-mx-4 mb-1.5 flex gap-1.5 overflow-x-auto px-4 pb-1">
          <button type="button" className={chip(!siteFilter)} onClick={() => setSiteFilter('')}>모든 사이트</button>
          {sites.map((s) => (
            <button key={s} type="button" className={chip(siteFilter === s)} onClick={() => setSiteFilter(siteFilter === s ? '' : s)}>
              {s}
            </button>
          ))}
        </div>
      )}
      {tags.length > 0 && (
        <div className="-mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4 pb-1">
          {tags.map((t) => (
            <button key={t} type="button" onClick={() => setTag(tag === t ? '' : t)} className={`flex-none rounded-full px-2.5 py-1 text-xs font-semibold ${tag === t ? 'bg-clay text-white' : 'bg-clay-soft text-clay-dark'}`}>
              #{t}
            </button>
          ))}
        </div>
      )}
      {list.length > 0 && (
        <div className="mb-2 flex items-center justify-between">
          <p className="text-sm font-bold text-neutral-500">{list.length}장</p>
          <BookBtn onClick={() => onBook([siteFilter, tag && `#${tag}`, ql && `「${q.trim()}」`].filter(Boolean).join(' · ') || '모든 캡쳐', list)} />
        </div>
      )}
      {list.length ? (
        <CaptureGrid items={list} onOpen={(i) => onOpen(list, i)} />
      ) : (
        <p className="py-12 text-center text-sm text-neutral-500">{captures.length ? '맞는 캡쳐가 없어요.' : '아직 모은 캡쳐가 없어요.'}</p>
      )}
    </div>
  )
}
