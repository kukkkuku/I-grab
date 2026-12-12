import { useState } from 'react'
import type { Folder, Site } from '../lib/types'
import { NEW_BOOK, dateBookName, parseTags } from '../lib/util'

export interface FieldValues {
  siteId: string
  folderId: string
  tags: string[]
  memo: string
  pageUrl: string
}

/** 캡쳐 정보 입력(책 · 사이트 · 태그 · 메모 · 페이지 주소). 새로 넣을 때와 고칠 때 같이 쓴다 */
export default function CaptureFields({ v, set, sites, folders, allTags, onNewFolder }: { v: FieldValues; set: (v: FieldValues) => void; sites: Site[]; folders: Folder[]; allTags: string[]; onNewFolder?: (name: string) => Promise<Folder> }) {
  const [tagText, setTagText] = useState('')
  const [newFolder, setNewFolder] = useState<string | null>(null)
  const makeFolder = async () => {
    const name = (newFolder ?? '').trim()
    if (!name || !onNewFolder) return
    const f = await onNewFolder(name)
    set({ ...v, folderId: f.id })
    setNewFolder(null)
  }
  const addTags = (s: string) => {
    const t = parseTags(s)
    if (t.length) set({ ...v, tags: [...new Set([...v.tags, ...t])] })
    setTagText('')
  }
  const suggest = allTags.filter((t) => !v.tags.includes(t)).slice(0, 12)
  const label = 'mb-1 mt-3 block text-sm font-semibold text-neutral-600'
  const input = 'w-full rounded-xl border border-neutral-300 bg-white px-3 py-2.5 text-[15px] outline-none focus:border-clay'
  return (
    <div>
      <label className={label} htmlFor="f-folder">어느 스크랩북에 담을까요?</label>
      {newFolder === null ? (
        <div className="flex gap-2">
          <select id="f-folder" value={v.folderId} onChange={(e) => set({ ...v, folderId: e.target.value })} className={input} data-testid="field-folder">
            <option value={NEW_BOOK}>+ 새 스크랩북 만들기 ({sites.find((x) => x.id === v.siteId)?.name ?? dateBookName()})</option>
            <option value="">스크랩북에 넣지 않음</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
          {onNewFolder && (
            <button type="button" onClick={() => setNewFolder('')} className="flex-none rounded-xl border border-neutral-300 bg-white px-3 text-sm font-semibold" data-testid="field-new-folder">
              + 새로
            </button>
          )}
        </div>
      ) : (
        <div className="flex gap-2">
          <input
            autoFocus
            value={newFolder}
            onChange={(e) => setNewFolder(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                void makeFolder()
              }
            }}
            placeholder="새 스크랩북 이름"
            className={input}
            data-testid="field-new-folder-name"
          />
          <button type="button" onClick={() => void makeFolder()} disabled={!newFolder.trim()} className="flex-none rounded-xl bg-ink px-3 text-sm font-bold text-white disabled:opacity-40" data-testid="field-new-folder-ok">
            만들기
          </button>
          <button type="button" onClick={() => setNewFolder(null)} className="flex-none px-1 text-sm text-neutral-500">
            취소
          </button>
        </div>
      )}

      <label className={label} htmlFor="f-site">어느 사이트에서?</label>
      <select id="f-site" value={v.siteId} onChange={(e) => set({ ...v, siteId: e.target.value })} className={input} data-testid="field-site">
        <option value="">사이트 없음</option>
        {sites.filter((s) => !s.hidden).map((s) => (
          <option key={s.id} value={s.id}>
            {s.name} · {s.category}
          </option>
        ))}
      </select>

      <label className={label} htmlFor="f-tags">태그</label>
      {v.tags.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {v.tags.map((t) => (
            <button key={t} type="button" onClick={() => set({ ...v, tags: v.tags.filter((x) => x !== t) })} className="rounded-full bg-clay px-2.5 py-1 text-xs font-semibold text-white" aria-label={`${t} 태그 빼기`}>
              #{t} ×
            </button>
          ))}
        </div>
      )}
      <input
        id="f-tags"
        value={tagText}
        onChange={(e) => {
          const s = e.target.value
          if (/[,\s]$/.test(s)) addTags(s)
          else setTagText(s)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            addTags(tagText)
          }
        }}
        onBlur={() => addTags(tagText)}
        placeholder="예: 타이포 그리드 다크모드 (띄어쓰기로 나눔)"
        className={input}
        data-testid="field-tags"
      />
      {suggest.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {suggest.map((t) => (
            <button key={t} type="button" onClick={() => set({ ...v, tags: [...v.tags, t] })} className="rounded-full bg-neutral-200 px-2.5 py-1 text-xs text-neutral-700">
              #{t}
            </button>
          ))}
        </div>
      )}

      <label className={label} htmlFor="f-memo">메모</label>
      <textarea id="f-memo" value={v.memo} onChange={(e) => set({ ...v, memo: e.target.value })} rows={3} placeholder="어디가 좋았는지 적어 두기" className={input} data-testid="field-memo" />

      <label className={label} htmlFor="f-url">페이지 주소 (선택)</label>
      <input id="f-url" value={v.pageUrl} onChange={(e) => set({ ...v, pageUrl: e.target.value })} inputMode="url" placeholder="캡쳐한 페이지 주소를 붙여넣으면 나중에 바로 열 수 있어요" className={input} />
    </div>
  )
}
