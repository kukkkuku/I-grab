import { useState } from 'react'
import Sheet from './Sheet'
import CaptureFields, { type FieldValues } from './CaptureFields'
import { normalizeUrl } from '../lib/sites'
import { NEW_BOOK, dateBookName, uniqueName } from '../lib/util'
import type { Capture, Folder, Site } from '../lib/types'

/** 캡쳐 정보 고치기 */
export default function EditDialog({ c, sites, folders, allTags, onClose, onSave, onNewFolder }: { c: Capture; sites: Site[]; folders: Folder[]; allTags: string[]; onClose: () => void; onSave: (c: Capture) => void; onNewFolder?: (name: string) => Promise<Folder> }) {
  const [v, setV] = useState<FieldValues>({ siteId: c.siteId ?? '', folderId: c.folderId ?? '', tags: c.tags, memo: c.memo, pageUrl: c.pageUrl ?? '' })
  const save = async () => {
    const s = sites.find((x) => x.id === v.siteId)
    let bookId = v.folderId || undefined
    if (bookId === NEW_BOOK) bookId = onNewFolder ? (await onNewFolder(uniqueName(s?.name ?? c.siteName ?? dateBookName(), folders.map((f) => f.name)))).id : undefined
    // 사이트를 바꾸지 않았으면 적어 둔 이름을 그대로 둔다(사이트를 지운 뒤에도 남도록)
    const keep = v.siteId === (c.siteId ?? '')
    onSave({
      ...c,
      siteId: s?.id,
      siteName: keep ? c.siteName : s?.name,
      siteUrl: keep ? c.siteUrl : s?.url,
      folderId: bookId,
      tags: v.tags,
      memo: v.memo.trim(),
      pageUrl: normalizeUrl(v.pageUrl) ?? undefined,
    })
  }
  return (
    <Sheet
      title="캡쳐 고치기"
      onClose={onClose}
      foot={
        <button type="button" onClick={save} className="w-full rounded-xl bg-ink py-3 text-[15px] font-bold text-white" data-testid="edit-save">
          저장
        </button>
      }
    >
      <img src={c.thumb} alt="" className="mx-auto max-h-40 rounded-xl ring-1 ring-black/10" />
      <CaptureFields v={v} set={setV} sites={sites} folders={folders} allTags={allTags} onNewFolder={onNewFolder} />
    </Sheet>
  )
}
