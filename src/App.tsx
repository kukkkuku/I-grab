import { useCallback, useEffect, useMemo, useState } from 'react'
import { Archive, Globe, LayoutGrid, Plus, Settings } from 'lucide-react'
import DrawerTab from './components/DrawerTab'
import SitesTab from './components/SitesTab'
import AllTab from './components/AllTab'
import AddDialog from './components/AddDialog'
import Viewer from './components/Viewer'
import EditDialog from './components/EditDialog'
import SiteDialog from './components/SiteDialog'
import NameDialog from './components/NameDialog'
import SettingsDialog from './components/SettingsDialog'
import SiteBadge from './components/SiteBadge'
import BrowserView from './components/BrowserView'
import BookView from './components/BookView'
import { listCaptures, listFolders, listSites, purgeOldTrash, putCapture, putFolder, putSite, removeFolder, removeSite, trashCaptures } from './lib/db'
import { fromPasteEvent } from './lib/clipboard'
import { shareCapture } from './lib/share'
import { clearVisit, markVisit, readVisit, type Visit } from './lib/visit'
import { uid } from './lib/util'
import type { Capture, Folder, Site } from './lib/types'

type Tab = 'drawer' | 'sites' | 'all'
const tabFromHash = (): Tab => (location.hash === '#/sites' ? 'sites' : location.hash === '#/all' ? 'all' : 'drawer')

type Modal =
  | { k: 'add'; imgs: Blob[]; pageUrls?: string[]; imageUrls?: (string | undefined)[]; siteId?: string; folderId?: string }
  | { k: 'edit'; c: Capture }
  | { k: 'site'; site?: Site }
  | { k: 'folder'; folder?: Folder }
  | { k: 'settings' }
  | null

export default function App() {
  const [tab, setTab] = useState<Tab>(tabFromHash)
  const [sites, setSites] = useState<Site[]>([])
  const [folders, setFolders] = useState<Folder[]>([])
  const [captures, setCaptures] = useState<Capture[]>([])
  const [openFolder, setOpenFolder] = useState<string | null>(null)
  const [siteFilter, setSiteFilter] = useState('')
  const [modal, setModal] = useState<Modal>(null)
  const [view, setView] = useState<{ ids: string[]; i: number } | null>(null)
  const [visit, setVisit] = useState<Visit | null>(null)
  const [browse, setBrowse] = useState<Site | null>(null)
  const [book, setBook] = useState<{ title: string; ids: string[] } | null>(null)
  /** 책 안에서 「사이트에서 담기」를 누르면, 사이트에서 담은 캡쳐를 이 책에 넣는다 */
  const [targetBook, setTargetBook] = useState<string | null>(null)
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null)

  const reload = useCallback(async () => {
    const [s, f, c] = await Promise.all([listSites(), listFolders(), listCaptures()])
    setSites(s)
    setFolders(f)
    setCaptures(c)
  }, [])
  useEffect(() => {
    void purgeOldTrash().then(reload)
  }, [reload])

  // 사이트에 다녀와서 앱으로 돌아오면 「캡쳐 넣기」를 권한다
  useEffect(() => {
    const check = () => document.visibilityState === 'visible' && setVisit(readVisit())
    check()
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    return () => {
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('focus', check)
    }
  }, [])

  // 아무 창도 없을 때 붙여넣기(⌘V · 길게 눌러 붙여넣기)하면 바로 캡쳐 넣기
  useEffect(() => {
    if (modal || view || browse || book) return
    const on = (e: ClipboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.('input,textarea,[contenteditable]')) return
      const c = fromPasteEvent(e)
      if (!c.images.length) return
      e.preventDefault()
      setModal({ k: 'add', imgs: c.images, siteId: readVisit()?.siteId })
    }
    document.addEventListener('paste', on)
    return () => document.removeEventListener('paste', on)
  }, [modal, view, browse, book])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 5000)
    return () => clearTimeout(t)
  }, [toast])

  const go = (t: Tab, keepFolder = false) => {
    setTab(t)
    if (t === 'drawer' && !keepFolder) setOpenFolder(null)
    history.replaceState(null, '', t === 'drawer' ? location.pathname + location.search : `#/${t}`)
  }

  const allTags = useMemo(() => {
    const n = new Map<string, number>()
    for (const c of captures) for (const t of c.tags) n.set(t, (n.get(t) ?? 0) + 1)
    return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t)
  }, [captures])
  const viewItems = useMemo(() => (view ? view.ids.map((id) => captures.find((c) => c.id === id)).filter((c): c is Capture => !!c) : []), [view, captures])
  const visitSite = visit ? sites.find((s) => s.id === visit.siteId) : undefined
  const targetBookName = targetBook ? folders.find((f) => f.id === targetBook)?.name : undefined

  const newFolder = async (name: string) => {
    const f = { id: uid(), name, created: Date.now() }
    await putFolder(f)
    setFolders(await listFolders())
    return f
  }

  const visitSiteNow = (s: Site) => {
    // 링크(<a target=_blank>)가 사이트를 열고, 여기서는 다녀온 기록만 남긴다
    markVisit(s.id)
  }
  const openAdd = (siteId?: string) => setModal({ k: 'add', imgs: [], siteId: siteId ?? readVisit()?.siteId })

  const tabBtn = (t: Tab, label: string, icon: React.ReactNode) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === t}
      onClick={() => go(t)}
      data-testid={`${t}-tab-btn`}
      className={`flex flex-none items-center gap-1 rounded-xl px-2.5 py-2 text-[15px] font-semibold ${tab === t ? 'bg-ink text-white' : 'text-neutral-500 active:bg-neutral-200'}`}
    >
      {icon}
      {label}
    </button>
  )

  return (
    <div className="mx-auto min-h-full max-w-xl overflow-x-hidden px-4 pb-28 md:max-w-3xl lg:max-w-5xl" style={{ paddingTop: 'calc(var(--safe-top) + 8px)' }}>
      <header className="mb-3 flex items-center justify-between gap-2">
        <div role="tablist" className="flex min-w-0 gap-0.5 overflow-x-auto">
          {tabBtn('drawer', '책장', <Archive size={18} />)}
          {tabBtn('sites', '사이트', <Globe size={18} />)}
          {tabBtn('all', '전체', <LayoutGrid size={18} />)}
        </div>
        <button type="button" onClick={() => setModal({ k: 'settings' })} aria-label="설정" className="rounded-full p-2 text-neutral-500 active:bg-neutral-200">
          <Settings size={22} />
        </button>
      </header>

      {tab === 'drawer' && (
        <DrawerTab
          folders={folders}
          captures={captures}
          openFolder={openFolder}
          setOpenFolder={setOpenFolder}
          onNewFolder={() => setModal({ k: 'folder' })}
          onFolderMenu={(f) => setModal({ k: 'folder', folder: f })}
          onOpen={(list, i) => setView({ ids: list.map((c) => c.id), i })}
          onBook={(title, list) => setBook({ title, ids: list.map((c) => c.id) })}
          onAddPhotos={(id) => setModal({ k: 'add', imgs: [], folderId: id })}
          onAddFromSites={(id) => {
            setTargetBook(id)
            go('sites')
          }}
        />
      )}
      {tab === 'sites' && targetBookName && (
        <div className="mb-3 flex items-center justify-between rounded-xl bg-clay-soft px-3 py-2 text-sm" data-testid="target-book">
          <span>
            담을 책: <b>{targetBookName}</b>
          </span>
          <button type="button" onClick={() => setTargetBook(null)} className="text-xs text-neutral-500">
            그만 담기
          </button>
        </div>
      )}
      {tab === 'sites' && (
        <SitesTab
          sites={sites}
          captures={captures}
          onBrowse={setBrowse}
          onVisit={visitSiteNow}
          onShowCaptures={(s) => {
            setSiteFilter(s.name)
            go('all')
          }}
          onAdd={() => setModal({ k: 'site' })}
          onEdit={(s) => setModal({ k: 'site', site: s })}
        />
      )}
      {tab === 'all' && <AllTab captures={captures} siteFilter={siteFilter} setSiteFilter={setSiteFilter} onOpen={(list, i) => setView({ ids: list.map((c) => c.id), i })} onBook={(title, list) => setBook({ title, ids: list.map((c) => c.id) })} />}

      {book && <BookView title={book.title} items={book.ids.map((id) => captures.find((c) => c.id === id)).filter((c): c is Capture => !!c)} onClose={() => setBook(null)} />}

      {/* 아래쪽: 다녀온 사이트 안내 + 캡쳐 넣기 */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 mx-auto max-w-xl px-4 md:max-w-3xl" style={{ paddingBottom: 'calc(var(--safe-bottom) + 14px)' }}>
        {book ? null : visitSite && !modal && !view ? (
          <div className="pointer-events-auto flex items-center gap-3 rounded-2xl bg-ink p-3 text-white shadow-lg" data-testid="visit-banner">
            <SiteBadge name={visitSite.name} size={38} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">{visitSite.name} 다녀오셨어요?</p>
              <p className="text-xs text-white/60">찍은 캡쳐를 바로 넣어요</p>
            </div>
            <button type="button" onClick={() => { clearVisit(); setVisit(null) }} className="px-1 text-xs text-white/60">
              닫기
            </button>
            <button type="button" onClick={() => openAdd(visitSite.id)} className="rounded-xl bg-clay px-3 py-2 text-sm font-bold" data-testid="visit-add">
              캡쳐 넣기
            </button>
          </div>
        ) : (
          !modal &&
          !view &&
          !(tab === 'drawer' && openFolder) && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => openAdd()}
                className="pointer-events-auto flex items-center gap-1.5 rounded-full bg-ink px-5 py-3.5 text-[15px] font-bold text-white shadow-lg"
                data-testid="add-open"
              >
                <Plus size={20} /> 캡쳐 넣기
              </button>
            </div>
          )
        )}
      </div>

      {toast && (
        <div className="fixed inset-x-0 top-0 z-50 mx-auto flex max-w-md justify-center px-4" style={{ paddingTop: 'calc(var(--safe-top) + 10px)' }}>
          <div className="flex items-center gap-3 rounded-full bg-ink px-4 py-2.5 text-sm text-white shadow-lg" role="status">
            {toast.text}
            {toast.undo && (
              <button type="button" onClick={() => { toast.undo!(); setToast(null) }} className="font-bold text-orange-300">
                되돌리기
              </button>
            )}
          </div>
        </div>
      )}

      {view && viewItems.length > 0 && (
        <Viewer
          items={viewItems}
          index={Math.min(view.i, viewItems.length - 1)}
          setIndex={(i) => setView({ ...view, i })}
          onClose={() => setView(null)}
          onEdit={(c) => setModal({ k: 'edit', c })}
          onShare={(c) => void shareCapture(c).then((r) => r === 'downloaded' && setToast({ text: '파일로 내려받았어요' })).catch((e: Error) => setToast({ text: e.message }))}
          onDelete={async (c) => {
            await trashCaptures([c.id], true)
            await reload()
            setToast({
              text: '휴지통에 넣었어요',
              undo: async () => {
                await trashCaptures([c.id], false)
                await reload()
              },
            })
          }}
        />
      )}

      {browse && (
        <BrowserView
          site={browse}
          onClose={() => setBrowse(null)}
          onSafari={(url) => {
            markVisit(browse.id)
            window.open(url, '_blank', 'noopener,noreferrer')
          }}
          onSave={(shots) => {
            const id = browse.id
            setBrowse(null)
            setModal({ k: 'add', imgs: shots.map((x) => x.blob), pageUrls: shots.map((x) => x.pageUrl), imageUrls: shots.map((x) => x.imageUrl), siteId: id, folderId: targetBook ?? undefined })
          }}
        />
      )}

      {modal?.k === 'add' && (
        <AddDialog
          initial={modal.imgs}
          pageUrls={modal.pageUrls}
          imageUrls={modal.imageUrls}
          siteId={modal.siteId}
          folderId={modal.folderId ?? (tab === 'drawer' ? openFolder ?? undefined : targetBook ?? undefined)}
          sites={sites}
          folders={folders}
          allTags={allTags}
          onNewFolder={newFolder}
          onClose={() => setModal(null)}
          onSaved={async (n) => {
            setModal(null)
            clearVisit()
            setVisit(null)
            await reload()
            setToast({ text: `캡쳐 ${n}장을 넣었어요` })
            if (targetBook) {
              setOpenFolder(targetBook)
              setTargetBook(null)
              go('drawer', true)
            }
          }}
        />
      )}
      {modal?.k === 'edit' && (
        <EditDialog
          c={modal.c}
          sites={sites}
          folders={folders}
          allTags={allTags}
          onNewFolder={newFolder}
          onClose={() => setModal(null)}
          onSave={async (c) => {
            await putCapture(c)
            setModal(null)
            await reload()
          }}
        />
      )}
      {modal?.k === 'site' && (
        <SiteDialog
          site={modal.site}
          categories={[...new Set(sites.map((s) => s.category))]}
          nextOrder={Math.max(0, ...sites.map((s) => s.order)) + 1}
          onClose={() => setModal(null)}
          onSave={async (s) => {
            await putSite(s)
            setModal(null)
            await reload()
          }}
          onRemove={async (s) => {
            await removeSite(s)
            setModal(null)
            await reload()
            setToast({ text: s.builtin ? `${s.name}을(를) 숨겼어요` : `${s.name}을(를) 지웠어요` })
          }}
        />
      )}
      {modal?.k === 'folder' && (
        <NameDialog
          title={modal.folder ? '책 고치기' : '새 책'}
          initial={modal.folder?.name}
          onClose={() => setModal(null)}
          onSave={async (name) => {
            const f = modal.folder ? { ...modal.folder, name } : { id: uid(), name, created: Date.now() }
            await putFolder(f)
            setModal(null)
            await reload()
            // 새 책은 만들자마자 열어 캡쳐를 담게 한다
            if (!modal.folder) setOpenFolder(f.id)
          }}
          onRemove={
            modal.folder
              ? async () => {
                  await removeFolder(modal.folder!.id)
                  setModal(null)
                  setOpenFolder(null)
                  await reload()
                }
              : undefined
          }
        />
      )}
      {modal?.k === 'settings' && <SettingsDialog onClose={() => setModal(null)} onChanged={() => void reload()} />}
    </div>
  )
}
